package com.skitto.photobooth;

import java.io.Closeable;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

final class BoothAssets implements Closeable {
    private final ZipFile apk;

    BoothAssets(String apkPath) throws IOException {
        apk = new ZipFile(apkPath);
    }

    InputStream open(String file) throws IOException {
        ZipEntry entry = apk.getEntry("assets/web/" + file);
        if (entry == null || entry.isDirectory()) throw new FileNotFoundException(file);
        return apk.getInputStream(entry);
    }

    @Override public void close() throws IOException {
        apk.close();
    }
}
