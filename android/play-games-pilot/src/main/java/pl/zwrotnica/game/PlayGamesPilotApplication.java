package pl.zwrotnica.game;

import android.app.Application;
import com.google.android.gms.games.PlayGamesSdk;

/** NEVER shipped in the normal app. Play Games SDK has automatic platform
 * authentication; review consent/data safety and enable only in a dedicated,
 * authorized adult test build with a real service project ID. */
public final class PlayGamesPilotApplication extends Application {
    @Override public void onCreate() {
        super.onCreate();
        if (configured()) PlayGamesSdk.initialize(this);
    }
    public boolean configured() {
        return !"0".equals(getString(R.string.game_services_project_id));
    }
}
