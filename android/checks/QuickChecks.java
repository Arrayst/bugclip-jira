package dev.arrayst.bugclip;
import java.nio.charset.StandardCharsets;
public final class QuickChecks {
    private static void expect(boolean ok) { if (!ok) throw new AssertionError(); }
    public static void main(String[] args) {
        expect(JiraClient.tenant(" https://Sample.atlassian.net/ ").equals("https://sample.atlassian.net"));
        expect(JiraClient.key(" qa-123 ").equals("QA-123"));
        for(String bad:new String[]{"http://x.atlassian.net","https://x.atlassian.net.example.com","https://x.atlassian.net:443","https://x.atlassian.net/path","https://x.atlassian.net?x=1","https://user@x.atlassian.net"})
            try { JiraClient.tenant(bad); throw new AssertionError("Accepted wrong tenant"); } catch(IllegalArgumentException expected) {}
        try { JiraClient.key("QA-1?x=2"); throw new AssertionError("Accepted wrong key"); } catch(IllegalArgumentException expected) {}
        byte[] jpg={ (byte)255, (byte)216, (byte)255 };
        expect(ReportActivity.mediaType(jpg,3).equals("image/jpeg"));
        byte[] png={(byte)137,80,78,71,13,10,26,10};
        expect(ReportActivity.mediaType(png,8).equals("image/png"));
        byte[] mp4="0000ftypisom".getBytes(StandardCharsets.UTF_8);
        expect(ReportActivity.mediaType(mp4,mp4.length).equals("video/mp4"));
        byte[] arbitrary="<html>bad request</html>".getBytes(StandardCharsets.UTF_8);
        expect(ReportActivity.mediaType(arbitrary,arbitrary.length).isEmpty());
        System.out.println("Android quick checks passed: site/key validation and media signatures");
    }
}
