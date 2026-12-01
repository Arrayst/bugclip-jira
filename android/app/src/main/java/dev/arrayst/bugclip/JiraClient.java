package dev.arrayst.bugclip;

import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Locale;
import java.util.UUID;

final class JiraClient {
    record Parent(String key, String summary, String project, String type, String typeName) {}
    final String site;
    private final String auth;

    JiraClient(String tenant, String email, String token) {
        site = tenant(tenant);
        if (email.trim().isEmpty() || token.trim().isEmpty() || email.contains(":")) throw new IllegalArgumentException("Jira 이메일과 토큰을 확인해 주세요.");
        auth = "Basic " + Base64.getEncoder().encodeToString((email.trim()+":"+token.trim()).getBytes(StandardCharsets.UTF_8));
    }
    static String tenant(String raw) {
        try {
            URI uri = URI.create(raw.trim());
            String h = uri.getHost();
            if ("https".equals(uri.getScheme()) && h != null && h.matches("[a-zA-Z0-9-]+\\.atlassian\\.net")
                    && uri.getPort() == -1 && uri.getUserInfo() == null && uri.getRawQuery() == null && uri.getRawFragment() == null
                    && ("".equals(uri.getRawPath()) || "/".equals(uri.getRawPath()))) return "https://" + h.toLowerCase(Locale.ROOT);
        } catch (IllegalArgumentException ignored) {}
        throw new IllegalArgumentException("https://팀이름.atlassian.net 형식으로 적어 주세요.");
    }
    static String key(String key) {
        String k=key.trim().toUpperCase(Locale.ROOT);
        if (!k.matches("[A-Z][A-Z0-9_]*-[0-9]{1,12}")) throw new IllegalArgumentException("상위 티켓 키를 확인해 주세요. 예: QA-123");
        return k;
    }
    private HttpURLConnection connect(String path, String method) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) URI.create(site + "/rest/api/3/" + path).toURL().openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setConnectTimeout(12000); conn.setReadTimeout(30000);
        conn.setRequestProperty("Authorization", auth);
        conn.setRequestProperty("Accept", "application/json");
        conn.setRequestMethod(method);
        return conn;
    }
    private String result(HttpURLConnection c) throws IOException {
        int code=c.getResponseCode();
        if(code<200||code>=300) throw new IOException("Jira 응답 " + code + ". 연결 또는 권한을 확인해 주세요.");
        try (InputStream in=c.getInputStream(); ByteArrayOutputStream bytes=new ByteArrayOutputStream()) {
            byte[] chunk=new byte[8192]; int read;
            while((read=in.read(chunk))!=-1) {
                if(bytes.size()+read>2_000_000)throw new IOException("Jira 응답이 너무 커요.");
                bytes.write(chunk,0,read);
            }
            return new String(bytes.toByteArray(), StandardCharsets.UTF_8);
        }
    }
    private JSONObject json(String path, JSONObject body) throws Exception {
        HttpURLConnection c=connect(path,body==null?"GET":"POST");
        try {
            if(body!=null){
                c.setDoOutput(true); c.setRequestProperty("Content-Type","application/json");
                try(OutputStream out=c.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}
            }
            return new JSONObject(result(c));
        } finally {c.disconnect();}
    }
    Parent parent(String input) throws Exception {
        String k=key(input);
        JSONObject obj=json("issue/"+k+"?fields=summary,project,issuetype",null);
        if(!key(obj.getString("key")).equals(k))throw new IOException("입력한 티켓과 Jira 응답이 달라요.");
        JSONObject f=obj.getJSONObject("fields");
        if(f.getJSONObject("issuetype").optBoolean("subtask",true))throw new IOException("하위 작업을 상위 티켓으로 쓸 수 없어요.");
        String project=f.getJSONObject("project").getString("id");
        if(!project.matches("[0-9]{1,20}"))throw new IOException("프로젝트를 확인할 수 없어요.");
        JSONObject choice=null;
        for(int start=0,page=0;page<20;page++){
            JSONObject meta=json("issue/createmeta/"+project+"/issuetypes?maxResults=50&startAt="+start,null);
            JSONArray types=meta.optJSONArray("issueTypes");
            if(types==null) types=meta.getJSONArray("values");
            for(int i=0;i<types.length();i++){
                JSONObject t=types.getJSONObject(i);
                if(!t.optBoolean("subtask"))continue;
                if(choice==null)choice=t;
                if(t.getString("name").matches("(?i)버그\\s*\\(하위\\)|bug\\s*\\(sub[- ]?task\\)|sub[- ]?task bug"))
                    return new Parent(k,f.optString("summary"),project,t.getString("id"),t.getString("name"));
            }
            start+=types.length();
            if(types.length()==0 || meta.optBoolean("isLast") || (meta.has("total") && start>=meta.optInt("total")))break;
        }
        if(choice==null)throw new IOException("이 프로젝트에 하위 작업 유형이 없어요.");
        return new Parent(k,f.optString("summary"),project,choice.getString("id"),choice.getString("name"));
    }
    String create(Parent p, String observed, String expected, String device) throws Exception {
        JSONArray paragraphs=new JSONArray();
        paragraph(paragraphs,"실제 결과: "+observed);
        if(!expected.trim().isEmpty())paragraph(paragraphs,"기대 결과: "+expected);
        if(!device.trim().isEmpty())paragraph(paragraphs,"테스트 기기: "+device);
        String title=observed.split("\n",2)[0];
        if(title.length()>150)title=title.substring(0,150);
        JSONObject fields=new JSONObject().put("project",new JSONObject().put("id",p.project()))
            .put("parent",new JSONObject().put("key",p.key())).put("issuetype",new JSONObject().put("id",p.type()))
            .put("summary",title).put("description",new JSONObject().put("type","doc").put("version",1).put("content",paragraphs));
        return key(json("issue",new JSONObject().put("fields",fields)).getString("key"));
    }
    private void paragraph(JSONArray a, String text) throws JSONException {
        a.put(new JSONObject().put("type","paragraph").put("content",
            new JSONArray().put(new JSONObject().put("type","text").put("text",text))));
    }
    void attach(String issue, File file, String mime) throws IOException {
        String boundary="BugClip"+UUID.randomUUID();
        HttpURLConnection c=connect("issue/"+key(issue)+"/attachments","POST");
        try {
            c.setDoOutput(true); c.setChunkedStreamingMode(8192);
            c.setRequestProperty("X-Atlassian-Token","no-check");
            c.setRequestProperty("Content-Type","multipart/form-data; boundary="+boundary);
            try (OutputStream out=c.getOutputStream(); InputStream in=new FileInputStream(file)) {
                String head="--"+boundary+"\r\nContent-Disposition: form-data; name=\"file\"; filename=\""+file.getName()+"\"\r\nContent-Type: "+mime+"\r\n\r\n";
                out.write(head.getBytes(StandardCharsets.UTF_8));
                byte[] buf=new byte[8192];int n;
                while((n=in.read(buf))!=-1)out.write(buf,0,n);
                out.write(("\r\n--"+boundary+"--\r\n").getBytes(StandardCharsets.UTF_8));
            }
            result(c);
        } finally {c.disconnect();}
    }
}
