package com.skitto.photobooth;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class VerifyBoothAssets {
    public static void main(String[] args) throws Exception {
        try (BoothAssets apk = new BoothAssets(args[0]); InputStream entry = apk.open("index.html")) {
            String html = new String(entry.readAllBytes(), StandardCharsets.UTF_8);
            if (!html.contains("We For Us")) throw new IllegalStateException("Incorrect booth entry page");
            Matcher references = Pattern.compile("(?:src|href)=\"/(assets/[^\"]+)\"").matcher(html);
            int count = 0;
            while (references.find()) {
                checkFile(apk, references.group(1));
                count++;
            }
            if (count < 2) throw new IllegalStateException("Missing script or stylesheet reference");
            checkFile(apk, "templates/we-for-us-2r-sheet.png");
            checkFile(apk, "templates/we-for-us-4r.png");
            checkFile(apk, "branding/we-for-us-app-icon.png");
            System.out.println("Verified bundled startup files using the app's APK loader.");
        }
    }

    private static void checkFile(BoothAssets apk, String file) throws Exception {
        try (InputStream input = apk.open(file)) {
            if (input.read() < 0) throw new IllegalStateException("Empty asset: " + file);
        }
    }
}
