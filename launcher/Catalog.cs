using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

public class Game {
    public string id, name, genre, image, slug, description, subtitle, guide, storyTitle;
    public string[] story;
    public string[][] screenshots, controls;
    public string version;
    public Release latest;
    public Asset build;
    public string installed;
    public string PathToGame { get { return Path.Combine(Catalog.Root, id, id + ".exe"); } }
    public bool Ready { get { return installed != null && File.Exists(PathToGame); } }
    public bool Update { get { return Ready && build != null && installed != build.digest; } }
}

public class Asset {
    public string name, digest, browser_download_url, state;
    public long size;
}

public class Release {
    public bool draft, prerelease;
    public string name, tag_name, body, published_at;
    public Asset[] assets;
    public string Notes {
        get {
            var blocks = Regex.Split((body ?? "").Replace("\r", "").Trim(), @"\n\s*\n");
            if (blocks[0].StartsWith("!["))
                return blocks.FirstOrDefault(b => !b.StartsWith("![") && !b.StartsWith("**")) ?? "";
            return String.Join("\n\n", blocks);
        }
    }
}

public static class Catalog {
    public static string Root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "OUTFRAME", "Games");
    const string Repo = "denterion/outframe-games";
    public static Stream Resource(string name) {
        return Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
    }

    public static Game[] Read() {
        using (var file = new StreamReader(Resource("games.json")))
            return new JavaScriptSerializer().Deserialize<Game[]>(file.ReadToEnd());
    }

    public static string Hash(string path) {
        using (var sha = SHA256.Create())
        using (var input = File.OpenRead(path))
            return "sha256:" + BitConverter.ToString(sha.ComputeHash(input)).Replace("-", "").ToLowerInvariant();
    }

    public static void Match(Game game, IEnumerable<Release> releases) {
        foreach (var release in releases.Where(r => !r.draft && !r.prerelease).OrderByDescending(r => r.published_at, StringComparer.Ordinal)) {
            var asset = release.assets.FirstOrDefault(a => a.state == "uploaded" &&
                Regex.IsMatch(a.name, "^" + Regex.Escape(game.id) + @"(?:_[\w.-]+)?\.exe$", RegexOptions.IgnoreCase));
            if (asset == null) continue;
            if (asset.size <= 0 || !Regex.IsMatch(asset.digest ?? "", "^sha256:[a-f0-9]{64}$") ||
                !asset.browser_download_url.StartsWith("https://github.com/" + Repo + "/releases/download/", StringComparison.Ordinal))
                throw new InvalidDataException("Не удалось проверить источник сборки " + game.name);
            game.latest = release;
            game.build = asset;
            return;
        }
    }

    public static async Task Refresh(Game[] games) {
        var releases = new List<Release>();
        using (var client = new WebClient()) {
            client.Encoding = Encoding.UTF8;
            client.Headers["User-Agent"] = "OutframeLauncher/1.0";
            for (int page = 1; ; page++) {
                var json = await client.DownloadStringTaskAsync("https://api.github.com/repos/" + Repo + "/releases?per_page=100&page=" + page);
                var batch = new JavaScriptSerializer { MaxJsonLength = 16000000 }.Deserialize<Release[]>(json);
                releases.AddRange(batch);
                if (batch.Length < 100) break;
            }
        }
        foreach (var g in games) {
            g.build = null;
            g.latest = null;
            Match(g, releases);
        }
    }

    public static async Task Install(Game g, WebClient client, CancellationToken token = default(CancellationToken)) {
        var asset = g.build;
        string target = g.PathToGame;
        Directory.CreateDirectory(Path.GetDirectoryName(target));
        string part = target + "." + Guid.NewGuid() + ".part";
        try {
            using (token.Register(client.CancelAsync))
                await client.DownloadFileTaskAsync(asset.browser_download_url, part);
            if (new FileInfo(part).Length != asset.size || await Task.Run(() => Hash(part)) != asset.digest)
                throw new InvalidDataException("Файл повреждён. Повтори загрузку.");
            token.ThrowIfCancellationRequested();
            if (File.Exists(target)) File.Replace(part, target, null);
            else File.Move(part, target);
            g.installed = asset.digest;
        } finally {
            if (File.Exists(part)) File.Delete(part);
        }
    }
}
