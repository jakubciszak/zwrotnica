package pl.zwrotnica.game;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

/** Local entitlement only: no server, scores, credentials, or raw player IDs. */
final class DeveloperPairing {
    private static final String CODE_HASH = "2c9e1e80de8481ad46cbc5f506b37596b4568c39f0266e40cddc9fa1e71ac3ee";
    static boolean acceptsCode(String input) {
        if (input == null) return false;
        String code = input.trim().toLowerCase(Locale.ROOT);
        if (!code.matches("[0-9a-f]{32}")) return false;
        try {
            byte[] calculated = MessageDigest.getInstance("SHA-256").digest(
                ("switchyard-developer-pair-v1:" + code).getBytes(StandardCharsets.UTF_8));
            byte[] expected = new byte[32];
            for (int i = 0; i < expected.length; i++) expected[i] = (byte)Integer.parseInt(CODE_HASH.substring(i*2,i*2+2),16);
            return MessageDigest.isEqual(calculated, expected);
        } catch (Exception ignored) { return false; }
    }
    static boolean matches(String bound, String actual) {
        return bound != null && !bound.isEmpty() && actual != null && MessageDigest.isEqual(
            bound.getBytes(StandardCharsets.UTF_8), actual.getBytes(StandardCharsets.UTF_8));
    }
}
