using System;
using System.IO;
using System.Net;
using System.Threading.Tasks;

class Test {
    static void Main() {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        Run().GetAwaiter().GetResult();
    }
    static async Task Run() {
        var games = Catalog.Read();
        await Catalog.Refresh(games);
        foreach (var game in games)
            Console.WriteLine(game.name + " " + game.latest.tag_name + " " + game.build.size);
        var g = games[1];
        Catalog.Root = Path.Combine(Path.GetTempPath(), Guid.NewGuid().ToString());
        using (var client = new WebClient()) {
            await Catalog.Install(g, client);
            if (!g.Ready || g.Update) throw new Exception("Install");
            string digest = g.build.digest;
            g.build.digest = "sha256:" + new string('0',64);
            if (!g.Update) throw new Exception("Update detection");
            string mock = Path.Combine(Catalog.Root,"mock");
            File.WriteAllText(mock,"test");
            g.build.browser_download_url = new Uri(mock).AbsoluteUri;
            g.build.size = 4;
            try {
                await Catalog.Install(g, client);
                throw new Exception("Accepted wrong hash");
            } catch (InvalidDataException) {}
            if (Catalog.Hash(g.PathToGame) != digest) throw new Exception("Lost previous version");
            g.build.digest = Catalog.Hash(mock);
            await Catalog.Install(g, client);
            if (g.Update || File.ReadAllText(g.PathToGame) != "test") throw new Exception("Replace");
            File.Delete(mock);
            File.Delete(g.PathToGame);
            Directory.Delete(Path.GetDirectoryName(g.PathToGame));
            Directory.Delete(Catalog.Root);
            Console.WriteLine("Install, update and integrity checks passed");
        }
    }
}
