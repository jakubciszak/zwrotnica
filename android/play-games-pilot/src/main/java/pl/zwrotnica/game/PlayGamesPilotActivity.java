package pl.zwrotnica.game;

import android.content.Intent;
import android.net.Uri;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import com.google.android.gms.games.GamesSignInClient;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.SnapshotsClient;
import com.google.android.gms.games.snapshot.Snapshot;
import com.google.android.gms.games.snapshot.SnapshotMetadata;
import com.google.android.gms.games.snapshot.SnapshotMetadataChange;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.json.JSONObject;

/**
 * Local pilot only. Can't recreate or overwrite an existing cloud copy.
 * Platform authentication and save storage are Google's; no player ID, email,
 * server-side auth code, account token, rankings, friends or game-server calls.
 */
public final class PlayGamesPilotActivity extends GameActivity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final String PREFIX = "switchyard-campaign-v1-";
    private static final int PICK = 9312, MAX_BYTES = 100000;
    private WebView page;
    private WebMessagePort port;
    private long active = 0, pickerId = 0, authRevision = 0;
    private boolean destroyed = false;

    @Override protected boolean isPlayGamesPilot() { return true; }

    @Override protected void onGamePageReady(WebView view) {
        if (!((PlayGamesPilotApplication)getApplication()).configured()) return;
        if (port != null) port.close();
        active = 0;
        page = view;
        WebMessagePort[] pair = view.createWebMessageChannel();
        port = pair[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort sender, WebMessage message) {
                if (!validPage() || sender != port || active != 0 || pickerId!=0) return;
                String raw = message.getData();
                if (raw == null || raw.length() > MAX_BYTES+1024) return;
                try {
                    JSONObject request = new JSONObject(raw);
                    long id = request.getLong("id");
                    String op = request.getString("op");
                    if (id <= 0 || request.length() != 3 || (!"save".equals(op) && !"load".equals(op) && !"connect".equals(op))) return;
                    byte[] data = null;
                    if ("save".equals(op)) {
                        String payload = request.getString("payload");
                        data = payload.getBytes(StandardCharsets.UTF_8);
                        JSONObject snapshot = new JSONObject(payload);
                        if (data.length > MAX_BYTES || snapshot.length()!=3 ||
                            !"switchyard-campaign-backup".equals(snapshot.getString("format")) ||
                            snapshot.getInt("version")!=1 || !snapshot.has("countries")) return;
                    } else if (!request.isNull("payload")) return;
                    active = id;
                    ++authRevision; // Discard any older passive auth result.
                    final byte[] backup = data;
                    GamesSignInClient signIn = PlayGames.getGamesSignInClient(PlayGamesPilotActivity.this);
                    signIn.isAuthenticated().addOnCompleteListener(t -> {
                        if (!active(id)) return;
                        if (t.isSuccessful() && t.getResult().isAuthenticated()) { reportAuth(true); execute(id,op,backup); }
                        else signIn.signIn().addOnCompleteListener(s -> {
                            if (!active(id)) return;
                            if (s.isSuccessful() && s.getResult().isAuthenticated()) { reportAuth(true); execute(id,op,backup); }
                            else { reportAuth(s.isSuccessful()?Boolean.FALSE:null); finish(id,"denied",null); }
                        });
                    });
                } catch (Exception e) {
                    if (active != 0) finish(active,"error",null);
                }
            }
        });
        view.postWebMessage(new WebMessage("switchyard-play-games-pilot",new WebMessagePort[]{pair[1]}),Uri.parse(ORIGIN));
        refreshAuth();
    }
    // Passive check only: never prompt or create a profile at startup/resume.
    // Unknown is distinct from a confirmed sign-out. No identity data is sent.
    private void refreshAuth() {
        if (!validPage() || active != 0 || pickerId != 0) return;
        final WebMessagePort currentPort = port;
        final long revision = ++authRevision;
        try {
            PlayGames.getGamesSignInClient(this).isAuthenticated().addOnCompleteListener(t -> {
                if (!validPage() || port != currentPort || revision != authRevision || active != 0 || pickerId != 0) return;
                reportAuth(t.isSuccessful() ? t.getResult().isAuthenticated() : null);
            });
        } catch (Exception ignored) { reportAuth(null); }
    }
    private void reportAuth(Boolean authenticated) {
        if (!validPage()) return;
        try {
            JSONObject response = new JSONObject().put("type","authState")
                .put("authenticated", authenticated == null ? JSONObject.NULL : authenticated);
            port.postMessage(new WebMessage(response.toString()));
        } catch (Exception ignored) {}
    }
    @Override protected void onResume() {
        super.onResume();
        refreshAuth();
    }
    private boolean validPage() {
        return !destroyed && page != null && isPilotEntry(page.getUrl()) && port != null;
    }
    private boolean active(long id) { return validPage() && active == id; }
    private void execute(long id, String op, byte[] backup) {
        if (!active(id)) return;
        if ("connect".equals(op)) {finish(id,"connected",null);return;}
        SnapshotsClient client= PlayGames.getSnapshotsClient(this);
        if ("save".equals(op)) {
            // Each manual checkpoint gets a unique name. No existing save
            // can be overwritten by a second device or newer app version.
            String name=PREFIX+UUID.randomUUID();
            client.open(name,true,SnapshotsClient.RESOLUTION_POLICY_MANUAL).addOnCompleteListener(t -> {
                if (!t.isSuccessful()) {finish(id,"error",null);return;}
                if (t.getResult().isConflict()) {
                    client.discardAndClose(t.getResult().getConflict().getSnapshot());
                    client.discardAndClose(t.getResult().getConflict().getConflictingSnapshot());
                    finish(id,"conflict",null);return;
                }
                Snapshot snapshot=t.getResult().getData();
                if (snapshot==null) {finish(id,"error",null);return;}
                if (!active(id)) {client.discardAndClose(snapshot);return;}
                if (!snapshot.getSnapshotContents().writeBytes(backup)) {
                    client.discardAndClose(snapshot);finish(id,"error",null);return;
                }
                SnapshotMetadataChange metadata = new SnapshotMetadataChange.Builder()
                    .setDescription("Switchyard campaign checkpoint").build();
                client.commitAndClose(snapshot,metadata).addOnCompleteListener(c ->
                    finish(id,c.isSuccessful()?"queued":"error",null));
            });
        } else {
            // Google owns the selection and sign-in UI. The user may manage
            // their snapshots there. Never auto-select or auto-delete a save.
            client.getSelectSnapshotIntent("Switchyard",false,true,SnapshotsClient.DISPLAY_LIMIT_NONE)
                .addOnCompleteListener(t -> {
                    if (!active(id)) return;
                    if (t.isSuccessful()) {
                        try {pickerId=id;startActivityForResult(t.getResult(),PICK);}
                        catch (Exception e) {finish(id,"error",null);}
                    } else finish(id,"error",null);
                });
        }
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        if (requestCode!=PICK)return;
        long id=pickerId;pickerId=0;
        if (id==0||active!=id)return;
        if (!active(id)||resultCode!=RESULT_OK||data==null) {finish(id,"cancelled",null);return;}
        SnapshotMetadata metadata=data.getParcelableExtra(SnapshotsClient.EXTRA_SNAPSHOT_METADATA);
        if(metadata==null||!metadata.getUniqueName().startsWith(PREFIX)){finish(id,"invalid",null);return;}
        SnapshotsClient client=PlayGames.getSnapshotsClient(this);
        client.open(metadata,SnapshotsClient.RESOLUTION_POLICY_MANUAL).addOnCompleteListener(t->{
            if (!t.isSuccessful()) {finish(id,"error",null);return;}
            if (t.getResult().isConflict()) {
                client.discardAndClose(t.getResult().getConflict().getSnapshot());
                client.discardAndClose(t.getResult().getConflict().getConflictingSnapshot());
                finish(id,"conflict",null);return;
            }
            Snapshot snapshot=t.getResult().getData();
            if(snapshot==null){finish(id,"error",null);return;}
            String result=null;
            try {
                byte[] bytes=snapshot.getSnapshotContents().readFully();
                if(bytes.length<=MAX_BYTES)result=new String(bytes,StandardCharsets.UTF_8);
            } catch(Exception ignored) {}
            client.discardAndClose(snapshot);
            finish(id,result==null?"invalid":"loaded",result);
        });
    }
    private void finish(long id,String status,String payload) {
        if(!active(id))return;
        active=0;
        try {
            JSONObject response=new JSONObject().put("id",id).put("status",status);
            if(payload!=null)response.put("payload",payload);
            port.postMessage(new WebMessage(response.toString()));
        } catch(Exception ignored) {}
        refreshAuth();
    }
    @Override protected void onDestroy() {
        destroyed=true;active=0;
        if(port!=null){port.close();port=null;}page=null;
        super.onDestroy();
    }
}
