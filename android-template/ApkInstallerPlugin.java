package ua.uaserver.uapm;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(name = "ApkInstaller")
public class ApkInstallerPlugin extends Plugin {
    private static final int MAX_REDIRECTS = 5;
    private static final int MIN_APK_BYTES = 500000;

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String urlString = call.getString("url");
        String requestedName = call.getString("fileName", "UA-Project-Manager-update.apk");
        if (urlString == null || !urlString.startsWith("https://")) {
            call.reject("Некоректне посилання на оновлення.");
            return;
        }

        Context context = getContext();
        if (Build.VERSION.SDK_INT >= 26 && !context.getPackageManager().canRequestPackageInstalls()) {
            Intent settings = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + context.getPackageName())
            );
            settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(settings);
            call.reject("Дозволь встановлення APK для програми, повернись і натисни «Оновити» ще раз.");
            return;
        }

        String cleanName = requestedName == null ? "UA-Project-Manager-update.apk" : requestedName.replaceAll("[^A-Za-z0-9._-]", "_");
        if (!cleanName.endsWith(".apk")) {
            cleanName = cleanName + ".apk";
        }
        final String safeFileName = cleanName;

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                File updatesDir = new File(context.getCacheDir(), "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    call.reject("Не вдалося створити тимчасову теку для оновлення.");
                    return;
                }
                File outFile = new File(updatesDir, safeFileName);
                File tmpFile = new File(updatesDir, safeFileName + ".part");
                if (tmpFile.exists()) {
                    tmpFile.delete();
                }

                String currentUrl = urlString;
                for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
                    if (!currentUrl.startsWith("https://")) {
                        call.reject("Небезпечний редирект під час завантаження APK.");
                        return;
                    }
                    URL target = new URL(currentUrl);
                    conn = (HttpURLConnection) target.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(60000);
                    conn.setRequestProperty("User-Agent", "UA-Project-Manager-Android/1.3");
                    conn.setRequestProperty("Accept", "application/vnd.android.package-archive,application/octet-stream,*/*");

                    int code = conn.getResponseCode();
                    if (code == HttpURLConnection.HTTP_MOVED_TEMP
                            || code == HttpURLConnection.HTTP_MOVED_PERM
                            || code == HttpURLConnection.HTTP_SEE_OTHER
                            || code == 307
                            || code == 308) {
                        String location = conn.getHeaderField("Location");
                        conn.disconnect();
                        conn = null;
                        if (location == null || location.isEmpty()) {
                            call.reject("Порожній редирект від сервера оновлень.");
                            return;
                        }
                        URL nextUrl = new URL(target, location);
                        currentUrl = nextUrl.toString();
                        continue;
                    }
                    if (code != HttpURLConnection.HTTP_OK) {
                        conn.disconnect();
                        call.reject("Сервер повернув помилку HTTP " + code + " під час завантаження APK.");
                        return;
                    }
                    break;
                }

                if (conn == null) {
                    call.reject("Забагато перенаправлень під час завантаження APK.");
                    return;
                }

                long totalBytes = 0;
                byte[] header = new byte[2];
                int headerLen = 0;
                try (InputStream rawIn = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream fos = new FileOutputStream(tmpFile)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = rawIn.read(buffer)) != -1) {
                        if (headerLen < 2 && read > 0) {
                            int copy = Math.min(2 - headerLen, read);
                            System.arraycopy(buffer, 0, header, headerLen, copy);
                            headerLen += copy;
                        }
                        fos.write(buffer, 0, read);
                        totalBytes += read;
                    }
                    fos.getFD().sync();
                }

                if (totalBytes < MIN_APK_BYTES || headerLen < 2 || header[0] != 0x50 || header[1] != 0x4B) {
                    tmpFile.delete();
                    call.reject("Завантажений файл пошкоджений або не є дійсним APK (розмір: " + totalBytes + " байт).");
                    return;
                }

                if (outFile.exists()) {
                    outFile.delete();
                }
                if (!tmpFile.renameTo(outFile)) {
                    call.reject("Не вдалося зберегти завантажений APK у кеш.");
                    return;
                }

                Uri apkUri = FileProvider.getUriForFile(
                    context,
                    context.getPackageName() + ".fileprovider",
                    outFile
                );
                Intent install = new Intent(Intent.ACTION_VIEW);
                install.setDataAndType(apkUri, "application/vnd.android.package-archive");
                install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);

                if (getActivity() != null) {
                    getActivity().runOnUiThread(() -> {
                        try {
                            context.startActivity(install);
                            call.resolve();
                        } catch (Exception err) {
                            call.reject("Не вдалося запустити інсталятор Android: " + err.getMessage());
                        }
                    });
                } else {
                    context.startActivity(install);
                    call.resolve();
                }
            } catch (Exception error) {
                call.reject("Помилка завантаження APK: " + error.getMessage());
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }).start();
    }
}
