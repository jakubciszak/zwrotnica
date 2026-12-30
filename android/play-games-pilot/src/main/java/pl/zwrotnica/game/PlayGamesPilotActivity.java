package pl.zwrotnica.game;

import android.content.Intent;
import android.app.AlertDialog;
import android.widget.EditText;
import android.widget.Toast;
import android.text.InputFilter;
import android.text.InputType;
import android.net.Uri;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import com.google.android.gms.games.GamesSignInClient;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.SnapshotsClient;
import com.google.android.gms.games.snapshot.Snapshot;
import com.google.android.gms.games.snapshot.SnapshotMetadata;
import com.google.android.gms.games.snapshot.SnapshotMetadataBuffer;
import java.security.MessageDigest;
import java.util.Arrays;
import com.google.android.gms.games.snapshot.SnapshotMetadataChange;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.json.JSONObject;

/**
 * Automatic updates compare the observed canonical content; conflicts stop safely.
 * No player ID leaves this native bridge; only a local hash binds automatic saves.
 * No email, server token, rankings, friends or game-server calls.
 */
public final class PlayGamesPilotActivity extends GameActivity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final String PREFIX = "switchyard-campaign-v1-";
    private static final String AUTO = PREFIX + "automatic";
    private byte[] expectedAuto = null;
    private boolean autoReadReady = false;
    private String readOwner = null;
    private static final int PICK = 9312, MAX_BYTES = 100000;
    private WebView page;
    private WebMessagePort port;
    private long active = 0, pickerId = 0, authRevision = 0;
    private boolean destroyed = false;
    private long developerRevision = 0;
    private boolean developerPairing = false, developerForeground = false;
    private AlertDialog developerDialog;

    @Override protected boolean isPlayGamesPilot() { return true; }
    @Override protected boolean isPlayGamesStore() { return getResources().getBoolean(R.bool.pgs_store_build); }

    @Override protected void onGamePageReady(WebView view) {
        if (!((PlayGamesPilotApplication)getApplication()).configured()) return;
        if (port != null) port.close();
        active = 0;
        autoReadReady = false;
        page = view;
        WebMessagePort[] pair = view.createWebMessageChannel();
        port = pair[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort sender, WebMessage message) {
                if (!validPage() || sender != port) return;
                String raw = message.getData();
                if (raw == null || raw.length() > MAX_BYTES+1024) return;
                if ("{\"type\":\"developerPair\"}".equals(raw)) {requestDeveloperPairing();return;}
                if (active != 0 || pickerId != 0) return;
                try {
                    JSONObject request = new JSONObject(raw);
                    long id = request.getLong("id");
                    String op = request.getString("op");
                    boolean automatic = "autoRead".equals(op) || "autoWrite".equals(op);
                    if (id <= 0 || request.length() != 3 || (!automatic && !"save".equals(op) && !"load".equals(op) && !"connect".equals(op))) return;
                    byte[] data = null;
                    if ("save".equals(op) || "autoWrite".equals(op)) {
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
                        if (t.isSuccessful() && t.getResult().isAuthenticated()) { reportAuth(true); if (automatic) autoOperation(id,op,backup); else {autoReadReady=false;execute(id,op,backup);} }
                        else if (automatic) {autoReadReady=false;reportAuth(t.isSuccessful()?Boolean.FALSE:null);finish(id,"denied",null);}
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
                .put("authenticated", authenticated == null ? JSONObject.NULL : authenticated).put("automatic",true).put("store",getResources().getBoolean(R.bool.pgs_store_build));
            port.postMessage(new WebMessage(response.toString()));
        } catch (Exception ignored) {}
        if(Boolean.TRUE.equals(authenticated)) refreshDeveloperAccess();
        else {++developerRevision;reportDeveloper(false);}
    }
    private android.content.SharedPreferences developerPrefs() {
        return getSharedPreferences("developer-preview-v1", MODE_PRIVATE);
    }
    private void reportDeveloper(boolean allowed) {
        if(!validPage())return;
        try {
            port.postMessage(new WebMessage(new JSONObject().put("type","developerState").put("authorized",allowed).toString()));
        } catch(Exception ignored) {}
    }
    private interface DeveloperOwner { void accept(String owner); }
    private void verifiedDeveloperOwner(DeveloperOwner callback) {
        try {
            PlayGames.getGamesSignInClient(this).isAuthenticated().addOnCompleteListener(t -> {
                if(!validPage() || !developerForeground || !t.isSuccessful() || !t.getResult().isAuthenticated()){callback.accept(null);return;}
                PlayGames.getPlayersClient(this).getCurrentPlayerId().addOnCompleteListener(p -> {
                    String owner=null;
                    try{if(validPage() && developerForeground && p.isSuccessful() && p.getResult()!=null && !p.getResult().isEmpty())owner=localOwner(p.getResult());}catch(Exception ignored){}
                    callback.accept(owner);
                });
            });
        }catch(Exception ignored){callback.accept(null);}
    }
    private void refreshDeveloperAccess() {
        if(!validPage()||!isPlayGamesStore())return;
        final long revision=++developerRevision;
        final WebMessagePort current=port;
        final String bound=developerPrefs().getString("owner",null);
        if(bound==null){reportDeveloper(false);return;}
        verifiedDeveloperOwner(owner -> {
            if(validPage()&&port==current&&revision==developerRevision)
                reportDeveloper(DeveloperPairing.matches(bound,owner));
        });
    }
    private void requestDeveloperPairing() {
        if(!validPage()||!developerForeground||!isPlayGamesStore()||developerPairing||developerPrefs().contains("owner"))return;
        developerPairing=true;
        final WebMessagePort current=port;
        verifiedDeveloperOwner(owner -> {
            if(!validPage()||port!=current||owner==null){developerPairing=false;return;}
            EditText input=new EditText(this);
            input.setSingleLine(true);
            input.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
            input.setFilters(new InputFilter[]{new InputFilter.LengthFilter(64)});
            input.setHint("Kod prywatny / Private code");
            developerDialog=new AlertDialog.Builder(this).setTitle("Tryb deweloperski / Developer preview")
                .setMessage("Upewnij się, że aktywne jest Twoje konto Google Play Games. Kod powiąże je z tym urządzeniem. / Confirm that your own Play Games account is active.")
                .setView(input).setNegativeButton("Anuluj / Cancel",null)
                .setPositiveButton("Połącz / Pair",(dialog,which)->{
                    String code=input.getText().toString();input.setText("");
                    if(!DeveloperPairing.acceptsCode(code)){Toast.makeText(this,"Nieprawidłowy kod / Invalid code",Toast.LENGTH_SHORT).show();return;}
                    verifiedDeveloperOwner(actual->{
                        if(!validPage()||!developerForeground||port!=current||!DeveloperPairing.matches(owner,actual)||developerPrefs().contains("owner"))return;
                        if(developerPrefs().edit().putString("owner",actual).commit()){
                            Toast.makeText(this,"Sparowano / Paired",Toast.LENGTH_SHORT).show();refreshDeveloperAccess();
                        }
                    });
                }).create();
            developerDialog.setOnDismissListener(dialog->{input.setText("");developerPairing=false;developerDialog=null;});
            developerDialog.show();
        });
    }
    @Override protected void onResume() {
        super.onResume();
        developerForeground=true;refreshAuth();refreshDeveloperAccess();
    }
    @Override protected void onPause() {
        developerForeground=false;++developerRevision;reportDeveloper(false);
        if(developerDialog!=null)developerDialog.dismiss();
        super.onPause();
    }
    private boolean validPage() {
        return !destroyed && page != null && isPilotEntry(page.getUrl()) && port != null;
    }
    private boolean active(long id) { return validPage() && active == id; }
    // Compare-and-write the single automatic slot. Earlier manual checkpoints are
    // never deleted. Player identity is used only as a local account guard.
    private String localOwner(String player) throws Exception {
        byte[] digest=MessageDigest.getInstance("SHA-256").digest(("switchyard-pgs-local:"+player).getBytes(StandardCharsets.UTF_8));
        return android.util.Base64.encodeToString(digest,android.util.Base64.NO_WRAP);
    }
    private void autoOperation(long id,String op,byte[] payload) {
        PlayGames.getPlayersClient(this).getCurrentPlayerId().addOnCompleteListener(t->{
            if(!active(id))return;
            if(!t.isSuccessful()||t.getResult()==null||t.getResult().isEmpty()){autoReadReady=false;finish(id,"error",null);return;}
            String owner;
            try{owner=localOwner(t.getResult());}catch(Exception e){finish(id,"error",null);return;}
            android.content.SharedPreferences prefs=getSharedPreferences("pgs-sync-owner",MODE_PRIVATE);
            String bound=prefs.getString("owner",null);
            if(bound!=null&&!bound.equals(owner)){autoReadReady=false;finish(id,"accountChanged",null);return;}
            if(bound==null&&!prefs.edit().putString("owner",owner).commit()){finish(id,"error",null);return;}
            SnapshotsClient client=PlayGames.getSnapshotsClient(this);
            if("autoRead".equals(op)) {
                autoReadReady=false;
                client.load(true).addOnCompleteListener(list->{
                    if(!list.isSuccessful()){finish(id,"error",null);return;}
                    SnapshotMetadataBuffer buffer=list.getResult().get();
                    String chosen=null;long newest=Long.MIN_VALUE;
                    try{
                        if(!active(id)||list.getResult().isStale()||buffer==null){finish(id,"error",null);return;}
                        for(SnapshotMetadata item:buffer){
                            String name=item.getUniqueName();
                            if(AUTO.equals(name)){chosen=AUTO;break;}
                            if(name.startsWith(PREFIX)){if(item.getLastModifiedTimestamp()>newest){chosen=name;newest=item.getLastModifiedTimestamp();}}
                        }
                    }finally{if(buffer!=null)buffer.release();}
                    if(chosen==null){expectedAuto=null;readOwner=owner;autoReadReady=true;finish(id,"autoEmpty",null);return;}
                    // The most recent manually created checkpoint bootstraps the slot.
                    // All older copies remain available in recovery.
                    boolean canonical=AUTO.equals(chosen);
                    client.open(chosen,false,SnapshotsClient.RESOLUTION_POLICY_MANUAL).addOnCompleteListener(open->{
                        Snapshot snapshot=openedSnapshot(id,client,open);if(snapshot==null)return;
                        try{
                            byte[] bytes=snapshot.getSnapshotContents().readFully();
                            client.discardAndClose(snapshot);
                            if(bytes.length==0||bytes.length>MAX_BYTES){finish(id,"invalid",null);return;}
                            PlayGames.getPlayersClient(this).getCurrentPlayerId().addOnCompleteListener(player->{
                                if(!active(id))return;
                                try{
                                    if(!player.isSuccessful()||!owner.equals(localOwner(player.getResult()))){finish(id,"accountChanged",null);return;}
                                    expectedAuto=canonical?bytes:null;readOwner=owner;autoReadReady=true;
                                    finish(id,canonical?"autoLoaded":"autoLegacy",new String(bytes,StandardCharsets.UTF_8));
                                }catch(Exception e){finish(id,"error",null);}
                            });
                        }catch(Exception e){client.discardAndClose(snapshot);finish(id,"error",null);}
                    });
                });
            }else{
                if(!autoReadReady||!owner.equals(readOwner)){finish(id,"retry",null);return;}
                byte[] expected=expectedAuto;autoReadReady=false;
                client.open(AUTO,expected==null,SnapshotsClient.RESOLUTION_POLICY_MANUAL).addOnCompleteListener(open->{
                    Snapshot snapshot=openedSnapshot(id,client,open);if(snapshot==null)return;
                    try{
                        byte[] bytes=snapshot.getSnapshotContents().readFully();
                        if(expected==null?bytes.length!=0:!Arrays.equals(expected,bytes)){
                            client.discardAndClose(snapshot);finish(id,"retry",null);return;
                        }
                        // Recheck identity immediately before writing, including account switches while opening.
                        PlayGames.getPlayersClient(this).getCurrentPlayerId().addOnCompleteListener(player->{
                            try{
                                if(!active(id)||!player.isSuccessful()||!owner.equals(localOwner(player.getResult()))){client.discardAndClose(snapshot);finish(id,"accountChanged",null);return;}
                                if(!snapshot.getSnapshotContents().writeBytes(payload)){client.discardAndClose(snapshot);finish(id,"error",null);return;}
                                SnapshotMetadataChange metadata=new SnapshotMetadataChange.Builder().setDescription("Switchyard automatic campaign sync").build();
                                client.commitAndClose(snapshot,metadata).addOnCompleteListener(c->finish(id,c.isSuccessful()?"autoQueued":"error",null));
                            }catch(Exception e){client.discardAndClose(snapshot);finish(id,"error",null);}
                        });
                    }catch(Exception e){client.discardAndClose(snapshot);finish(id,"error",null);}
                });
            }
        });
    }
    private Snapshot openedSnapshot(long id,SnapshotsClient client,com.google.android.gms.tasks.Task<SnapshotsClient.DataOrConflict<Snapshot>> task){
        if(!task.isSuccessful()){finish(id,"error",null);return null;}
        if(task.getResult().isConflict()){
            client.discardAndClose(task.getResult().getConflict().getSnapshot());
            client.discardAndClose(task.getResult().getConflict().getConflictingSnapshot());
            finish(id,"conflict",null);return null;
        }
        Snapshot s=task.getResult().getData();
        if(s==null){finish(id,"error",null);return null;}
        if(!active(id)){client.discardAndClose(s);return null;}
        return s;
    }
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
        destroyed=true;active=0;++developerRevision;
        if(developerDialog!=null)developerDialog.dismiss();
        if(port!=null){port.close();port=null;}page=null;
        super.onDestroy();
    }
}
