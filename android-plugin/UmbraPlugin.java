package org.umbra.ii;
import android.app.ActivityManager;
import android.content.Context;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.*;

@CapacitorPlugin(name = "Umbra")
public class UmbraPlugin extends Plugin {
  private Process proc;
  private File dir() { File d = new File(getContext().getFilesDir(), "models"); d.mkdirs(); return d; }
  private void res(PluginCall c, boolean ok, String k, String v) {
    JSObject o = new JSObject(); o.put("ok", ok); if (k != null) o.put(k, v); c.resolve(o);
  }

  @PluginMethod public void device(PluginCall c) {
    ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
    ((ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(mi);
    JSObject o = new JSObject(); o.put("ramGb", Math.round(mi.totalMem / 1073741824.0)); c.resolve(o);
  }

  @PluginMethod public void models(PluginCall c) {
    JSArray a = new JSArray(); File[] fs = dir().listFiles();
    if (fs != null) for (File f : fs) if (f.getName().endsWith(".gguf")) a.put(f.getName());
    JSObject o = new JSObject(); o.put("files", a); c.resolve(o);
  }

  // Lance llama-server (embarqué comme libllama_server.so) depuis le dossier des libs natives.
  @PluginMethod public void start(PluginCall c) {
    try {
      if (proc != null) proc.destroy();
      File exe = new File(getContext().getApplicationInfo().nativeLibraryDir, "libllama_server.so");
      if (!exe.exists()) { res(c, false, "error", "moteur absent de l'APK"); return; }
      int ctx = c.getInt("ctx", 4096);
      proc = new ProcessBuilder(exe.getPath(), "-m", new File(dir(), c.getString("model")).getPath(),
        "--host", "127.0.0.1", "--port", "8080", "-c", String.valueOf(ctx)).redirectErrorStream(true).start();
      final Process p = proc;
      new Thread(() -> { try { byte[] b = new byte[4096]; while (p.getInputStream().read(b) >= 0) {} } catch (IOException e) {} }).start();
      res(c, true, null, null);
    } catch (Exception e) { res(c, false, "error", String.valueOf(e.getMessage())); }
  }

  @PluginMethod public void stop(PluginCall c) { if (proc != null) proc.destroy(); c.resolve(); }

  // Téléchargement avec reprise (Range) : relancer continue le fichier .part
  @PluginMethod public void download(PluginCall c) {
    final String url = c.getString("url");
    new Thread(() -> {
      try {
        String name = URLDecoder.decode(url.split("\\?")[0].replaceAll(".*/", ""), "UTF-8");
        if (!name.endsWith(".gguf")) { res(c, false, "error", "URL .gguf attendue"); return; }
        File tmp = new File(dir(), name + ".part"); long have = tmp.exists() ? tmp.length() : 0;
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        if (have > 0) h.setRequestProperty("Range", "bytes=" + have + "-");
        h.connect();
        int code = h.getResponseCode();
        if (code < 200 || code > 299) { res(c, false, "error", "HTTP " + code); return; }
        boolean resumed = code == 206;
        long got = resumed ? have : 0, total = got + Math.max(0, h.getContentLengthLong()), last = 0;
        try (OutputStream o = new FileOutputStream(tmp, resumed); InputStream i = h.getInputStream()) {
          byte[] b = new byte[65536]; int n;
          while ((n = i.read(b)) >= 0) {
            o.write(b, 0, n); got += n;
            if (got - last > 2000000) {
              last = got; JSObject p = new JSObject();
              p.put("name", name); p.put("got", got); p.put("total", total); notifyListeners("progress", p);
            }
          }
        }
        tmp.renameTo(new File(dir(), name)); res(c, true, "name", name);
      } catch (Exception e) { res(c, false, "error", String.valueOf(e.getMessage())); }
    }).start();
  }
}
