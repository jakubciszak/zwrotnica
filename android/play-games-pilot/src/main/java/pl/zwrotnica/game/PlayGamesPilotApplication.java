package pl.zwrotnica.game;

import android.app.Application;
import com.google.android.gms.games.PlayGamesSdk;

/** Play Games SDK has automatic platform authentication. A project ID of zero keeps it inert for offline verification. */
public final class PlayGamesPilotApplication extends Application {
    @Override public void onCreate() {
        super.onCreate();
        if (configured()) PlayGamesSdk.initialize(this);
    }
    public boolean configured() {
        return !"0".equals(getString(R.string.game_services_project_id));
    }
}
