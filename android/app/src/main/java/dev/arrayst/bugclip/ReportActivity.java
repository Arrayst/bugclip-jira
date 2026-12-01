package dev.arrayst.bugclip;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.text.*;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class ReportActivity extends Activity {
    static final int MAX_MEDIA = 20*1024*1024;
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private static JiraClient sessionClient;
    private EditText observed, expected, tenant, email, token, parentKey;
    private TextView status, route, media;
    private LinearLayout preview;
    private CheckBox sendMedia, device;
    private Button qa, verify, submit, remember, retry, reset, remove;
    private JiraClient verifiedClient;
    private JiraClient.Parent parent;
    private boolean busy, uncertain, pendingAttachment;
    private String created="";
    private File attachment;
    private String mime="";
    private String deviceInfo() {return Build.MODEL+" · Android "+Build.VERSION.RELEASE;}
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private LinearLayout col(){LinearLayout v=new LinearLayout(this);v.setOrientation(LinearLayout.VERTICAL);return v;}
    private TextView label(LinearLayout root,String text,int size,int color){
        TextView t=new TextView(this);t.setText(text);t.setTextSize(size);t.setTextColor(color);
        t.setPadding(0,dp(5),0,dp(5));root.addView(t);return t;
    }
    private EditText field(LinearLayout root,String hint,int max,int type){
        EditText e=new EditText(this);e.setHint(hint);e.setTextSize(16);e.setInputType(type);
        e.setFilters(new InputFilter[]{new InputFilter.LengthFilter(max)});e.setSaveEnabled(false);root.addView(e);return e;
    }
    private Button button(LinearLayout root,String title,Runnable callback){
        Button b=new Button(this);b.setAllCaps(false);b.setText(title);b.setOnClickListener(v->callback.run());root.addView(b);return b;
    }
    private CheckBox check(LinearLayout root,String title){
        CheckBox b=new CheckBox(this);b.setText(title);root.addView(b);return b;
    }
    private String val(EditText e){return e.getText().toString().trim();}
    private SharedPreferences prefs(){return getSharedPreferences("targets",MODE_PRIVATE);}
    private void message(String s){status.setText(s);}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        File[] old=getCacheDir().listFiles((dir,name)->name.startsWith("qa-"));
        if(old!=null)for(File file:old)if(System.currentTimeMillis()-file.lastModified()>43_200_000L)file.delete();
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(0xfff3f6fc);
        LinearLayout root=col();scroll.addView(root);
        root.setPadding(dp(22),dp(20),dp(22),dp(24));
        root.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(dp(22),dp(20)+i.getSystemWindowInsetTop(),dp(22),dp(24)+i.getSystemWindowInsetBottom());return i;
        });
        label(root,"BUGCLIP  /  MOBILE QA",13,0xff2858dd);
        label(root,"버그 제보",31,0xff142746).setTypeface(null,Typeface.BOLD);
        label(root,"스샷·녹화를 공유하거나, 문제를 한 줄로 적어 주세요.",15,0xff40526b);
        qa=button(root,"다른 앱 위에 QA 버튼 켜기",this::toggleOverlay);
        observed=field(root,"실제 결과 · 예: 저장 눌러도 창이 그대로예요",2500,InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        observed.setMinLines(2);
        expected=field(root,"기대 결과 (선택)",1500,InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        button(root,"메모 복사 (Jira 없이)",()->{
            String memo=val(observed);
            if(memo.isEmpty()){message("복사할 실제 결과를 적어 주세요.");return;}
            String expectation=val(expected);
            getSystemService(android.content.ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("BugClip",memo+(expectation.isEmpty()?"":"\n기대: "+expectation)));
            message("메모를 복사했어요. 첨부는 복사하지 않았어요.");
        });
        device=check(root,"기종·Android 버전 포함 ("+deviceInfo()+")");
        media=label(root,"첨부 없음 · 갤러리 공유에서 BugClip QA 선택",14,0xff40526b);
        preview=col();root.addView(preview);
        sendMedia=check(root,"미리보기한 파일을 Jira에 첨부");
        remove=button(root,"첨부 빼기",this::discardMedia);
        sendMedia.setVisibility(View.GONE);remove.setVisibility(View.GONE);
        label(root,"Jira 상위 티켓",20,0xff142746).setTypeface(null,Typeface.BOLD);
        label(root,"연결 확인은 티켓을 만들지 않아요. 토큰은 이 앱이 실행 중인 동안만 메모리에 남아요.",13,0xff40526b);
        tenant=field(root,"https://팀이름.atlassian.net",180,InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
        email=field(root,"Atlassian 이메일",240,InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        token=field(root,"조직이 허용한 Jira API 토큰",2048,InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        token.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        parentKey=field(root,"상위 티켓 키 · 예: QA-123",64,InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS);
        route=label(root,"상위 티켓 미확인",14,0xff40526b);
        button(root,"Jira 연결 끊기",()->{
            if(busy)return;
            sessionClient=null;verifiedClient=null;parent=null;token.setText("");
            route.setText("상위 티켓 미확인");message("이 앱의 Jira 연결을 끊었어요.");refresh();
        });
        verify=button(root,"연결하고 상위 티켓 확인",this::verifyParent);
        remember=button(root,"이 티켓을 기본 상위 티켓으로 저장",this::saveDefault);
        submit=button(root,"Jira 제보 검토",this::confirmSend);
        retry=button(root,"같은 티켓에 파일만 다시 첨부",this::retryAttachment);
        reset=button(root,"새 제보 시작",this::newDraft);
        status=label(root,"",14,0xff224891);status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        setContentView(scroll);
        tenant.setText(prefs().getString("site",""));
        parentKey.setText(prefs().getString("parent",""));
        TextWatcher dirty=new TextWatcher(){
            public void beforeTextChanged(CharSequence s,int start,int count,int after){}
            public void onTextChanged(CharSequence s,int start,int before,int count){
                if(!busy&&created.isEmpty()){parent=null;route.setText("상위 티켓 미확인");refresh();}
            }
            public void afterTextChanged(Editable x){}
        };
        for(EditText f:new EditText[]{tenant,email,token,parentKey})f.addTextChangedListener(dirty);
        if(state!=null){observed.setText(state.getString("memo",""));expected.setText(state.getString("expected",""));uncertain=state.getBoolean("uncertain",false);created=state.getString("created","");}
        if(state==null)receive(getIntent());
        if(sessionClient!=null&&!val(parentKey).isEmpty()&&!busy&&created.isEmpty()&&!uncertain) verifyParent();
        refresh();
    }
    @Override protected void onSaveInstanceState(Bundle out){
        out.putString("memo",val(observed));out.putString("expected",val(expected));
        out.putString("created",created);out.putBoolean("uncertain",uncertain||busy);super.onSaveInstanceState(out);
    }
    @Override protected void onNewIntent(Intent i){super.onNewIntent(i);if(!busy&&created.isEmpty()&&!uncertain){setIntent(i);receive(i);}}
    @Override protected void onResume(){super.onResume();refresh();}
    @Override protected void onDestroy(){
        io.shutdown(); if(attachment!=null&&!busy)attachment.delete(); super.onDestroy();
    }
    private void refresh(){
        if(qa==null)return;
        qa.setText(BubbleService.active?"QA 버튼 끄기":"다른 앱 위에 QA 버튼 켜기");
        boolean editable=!busy&&created.isEmpty()&&!uncertain;
        for(EditText f:new EditText[]{tenant,email,token,parentKey,observed,expected})f.setEnabled(editable);
        verify.setEnabled(editable);remember.setEnabled(editable&&parent!=null);submit.setEnabled(editable&&parent!=null);
        retry.setVisibility(pendingAttachment&&!created.isEmpty()&&attachment!=null?View.VISIBLE:View.GONE);
        retry.setEnabled(!busy);
        reset.setVisibility(!created.isEmpty()||uncertain?View.VISIBLE:View.GONE);reset.setEnabled(!busy);
        sendMedia.setEnabled(editable);remove.setEnabled(editable);
    }
    private void toggleOverlay(){
        if(BubbleService.active){stopService(new Intent(this,BubbleService.class));qa.postDelayed(this::refresh,220);return;}
        if(!Settings.canDrawOverlays(this)){
            new AlertDialog.Builder(this).setTitle("QA 버튼은 별도 권한이 필요해요")
                    .setMessage("테스트폰에서 승인한 경우에만 켜세요. 화면을 자동으로 찍거나 읽지 않아요. 권한을 켜고 돌아온 뒤 버튼을 다시 눌러 주세요.")
                    .setNegativeButton("취소",null).setPositiveButton("설정 열기",(d,w)->{
                        try{startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:"+getPackageName())));}
                        catch(ActivityNotFoundException e){message("기기의 설정에서 ‘다른 앱 위에 표시’를 확인해 주세요.");}
                    }).show();return;
        }
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},16);return;
        }
        startForegroundService(new Intent(this,BubbleService.class));qa.postDelayed(this::refresh,400);
    }
    @Override public void onRequestPermissionsResult(int code,String[] perms,int[] grants){
        super.onRequestPermissionsResult(code,perms,grants);
        if(code==16){if(grants.length>0&&grants[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)toggleOverlay();
            else message("QA 모드를 쉽게 끌 수 있도록 알림 권한이 필요해요. 공유 제보는 권한 없이도 가능해요.");}
    }
    private void receive(Intent i){
        if(i==null||!Intent.ACTION_SEND.equals(i.getAction()))return;
        Uri uri;
        try{uri=i.getParcelableExtra(Intent.EXTRA_STREAM);}
        catch(RuntimeException e){message("공유 파일을 읽을 수 없어요.");return;}
        if(uri==null||!"content".equals(uri.getScheme())){message("갤러리에서 이미지 또는 영상을 공유해 주세요.");return;}
        busy=true;message("공유한 파일을 여는 중…");refresh();
        io.execute(()->{
            File f=null;String type="";String problem="";
            try(InputStream in=getContentResolver().openInputStream(uri)){
                if(in==null)throw new IOException();
                byte[] header=new byte[16];int n=0;
                while(n<header.length){int k=in.read(header,n,header.length-n);if(k<0)break;n+=k;}
                type=mediaType(header,n);
                if(type.isEmpty())throw new IOException("JPG, PNG, WebP, MP4, MOV만 받을 수 있어요.");
                String ext=switch(type){case "image/jpeg"->"jpg";case "image/png"->"png";case "image/webp"->"webp";case "video/quicktime"->"mov";default->"mp4";};
                f=new File(getCacheDir(),"qa-"+UUID.randomUUID()+"."+ext);
                try(OutputStream out=new FileOutputStream(f)){
                    out.write(header,0,n);byte[] b=new byte[8192];int len,total=n;
                    while((len=in.read(b))!=-1){total+=len;if(total>MAX_MEDIA)throw new IOException("첨부는 20 MB까지 가능해요.");out.write(b,0,len);}
                }
            }catch(Exception e){if(f!=null)f.delete();f=null;problem=(e instanceof IOException&&e.getMessage()!=null&&e.getMessage().endsWith("요."))?e.getMessage():"공유 파일을 읽지 못했어요.";}
            final File ready=f;final String format=type,error=problem;
            runOnUiThread(()->{if(isDestroyed()){if(ready!=null)ready.delete();return;}
                busy=false;if(ready!=null){discardMedia();attachment=ready;mime=format;showMedia();message("첨부를 검토하고 보낼 파일만 체크하세요.");}
                else message(error);refresh();
                if(ready!=null&&parent==null&&sessionClient!=null&&!val(parentKey).isEmpty())verifyParent();});
        });
    }
    static String mediaType(byte[] h,int n){
        if(n>=3&&(h[0]&255)==255&&(h[1]&255)==216&&(h[2]&255)==255)return "image/jpeg";
        if(n>=8&&(h[0]&255)==137&&at(h,1,"PNG\r\n\u001a\n"))return "image/png";
        if(n>=12&&at(h,0,"RIFF")&&at(h,8,"WEBP"))return "image/webp";
        if(n>=12&&at(h,4,"ftyp")){
            if(at(h,8,"qt  "))return "video/quicktime";
            if(at(h,8,"isom")||at(h,8,"iso2")||at(h,8,"mp41")||at(h,8,"mp42")||at(h,8,"avc1")||at(h,8,"M4V "))return "video/mp4";
        }
        return "";
    }
    private static boolean at(byte[] b,int start,String s){for(int i=0;i<s.length();i++)if((b[start+i]&255)!=s.charAt(i))return false;return true;}
    private void discardMedia(){
        if(attachment!=null)attachment.delete();attachment=null;mime="";preview.removeAllViews();
        media.setText("첨부 없음 · 갤러리 공유에서 BugClip QA 선택");
        sendMedia.setChecked(false);sendMedia.setVisibility(View.GONE);remove.setVisibility(View.GONE);
    }
    private void showMedia(){
        preview.removeAllViews();
        media.setText((mime.startsWith("image/")?"공유 이미지":"공유 영상")+" · "+(attachment.length()/1024)+" KB");
        if(mime.startsWith("image/")){
            BitmapFactory.Options opts=new BitmapFactory.Options();opts.inJustDecodeBounds=true;
            BitmapFactory.decodeFile(attachment.getPath(),opts);
            if(opts.outWidth<1||opts.outHeight<1){discardMedia();return;}
            opts.inJustDecodeBounds=false;opts.inSampleSize=1;
            while(Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>1500)opts.inSampleSize*=2;
            Bitmap bitmap=BitmapFactory.decodeFile(attachment.getPath(),opts);
            if(bitmap==null){discardMedia();return;}
            ImageView image=new ImageView(this);image.setContentDescription("캡처 미리보기");image.setImageBitmap(bitmap);
            image.setScaleType(ImageView.ScaleType.FIT_CENTER);preview.addView(image,new LinearLayout.LayoutParams(-1,dp(230)));
        }else{
            VideoView v=new VideoView(this);preview.addView(v,new LinearLayout.LayoutParams(-1,dp(230)));
            MediaController controls=new MediaController(this);v.setMediaController(controls);v.setVideoURI(Uri.fromFile(attachment));
            v.setOnErrorListener((p,w,e)->{discardMedia();message("재생할 수 없는 영상은 첨부하지 않아요.");return true;});
            button(preview,"영상 미리보기",v::start);
        }
        sendMedia.setVisibility(View.VISIBLE);remove.setVisibility(View.VISIBLE);
    }
    private void verifyParent(){
        if(busy||uncertain||!created.isEmpty())return;
        final JiraClient client;final String key;
        try{
            String site=JiraClient.tenant(val(tenant));key=JiraClient.key(val(parentKey));
            client=val(token).isEmpty()&&sessionClient!=null&&sessionClient.site.equals(site)?sessionClient:new JiraClient(site,val(email),val(token));
        }catch(IllegalArgumentException e){message(e.getMessage());return;}
        busy=true;parent=null;message("Jira 상위 티켓을 확인하는 중…");refresh();
        io.execute(()->{
            try{
                JiraClient.Parent p=client.parent(key);
                runOnUiThread(()->{if(isDestroyed())return;sessionClient=verifiedClient=client;parent=p;
                    token.setText("");route.setText(p.key()+" · "+p.summary()+"\n유형: "+p.typeName());busy=false;message("보낼 곳을 확인했어요.");refresh();});
            }catch(Exception e){runOnUiThread(()->{if(isDestroyed())return;busy=false;message(safeError(e));refresh();});}
        });
    }
    private String safeError(Exception e){
        String s=e.getMessage();
        return s!=null&&(s.startsWith("Jira 응답 ")||s.endsWith("어요."))?s:"연결을 확인해 주세요.";
    }
    private void saveDefault(){
        if(parent==null||verifiedClient==null||busy)return;
        prefs().edit().putString("site",verifiedClient.site).putString("parent",parent.key()).apply();
        message("다음 제보에서 "+parent.key()+"를 기본으로 불러와요.");
    }
    private void confirmSend(){
        if(busy||parent==null||verifiedClient==null||!created.isEmpty()||uncertain)return;
        String memo=val(observed), expectation=val(expected), info=device.isChecked()?deviceInfo():"";
        if(memo.isEmpty()){message("실제 결과를 한 줄 적어 주세요.");observed.requestFocus();return;}
        final JiraClient c=verifiedClient;final JiraClient.Parent p=parent;
        final boolean withMedia=sendMedia.isChecked()&&attachment!=null;
        new AlertDialog.Builder(this).setTitle("Jira에 제보할까요?")
                .setMessage(c.site+"\n"+p.key()+" · "+p.summary()+"\n"+p.typeName()+(withMedia?" + 첨부 1개":" · 첨부 없음"))
                .setNegativeButton("취소",null).setPositiveButton("전송",(d,w)->doSend(c,p,memo,expectation,info,withMedia)).show();
    }
    private void doSend(JiraClient c,JiraClient.Parent p,String memo,String expectation,String info,boolean withMedia){
        busy=true;refresh();message("Jira 하위 작업을 만드는 중…");
        File file=withMedia?attachment:null;String format=mime;
        io.execute(()->{
            final String key;
            try{key=c.create(p,memo,expectation,info);}
            catch(Exception e){runOnUiThread(()->{if(isDestroyed())return;busy=false;uncertain=true;
                message("등록을 확인하지 못했어요. 중복을 막으려면 Jira에서 먼저 확인하세요.");refresh();});return;}
            boolean success=true;
            if(file!=null)try{c.attach(key,file,format);}catch(Exception e){success=false;}
            final boolean attached=success;
            runOnUiThread(()->{if(isDestroyed())return;created=key;busy=false;pendingAttachment=!attached;
                message(attached?key+" 등록 완료.":key+" 등록 완료, 첨부 확인 필요. Jira에 파일이 없다면 같은 티켓에 다시 첨부하세요.");refresh();});
        });
    }
    private void retryAttachment(){
        if(busy||!pendingAttachment||created.isEmpty()||attachment==null||verifiedClient==null)return;
        new AlertDialog.Builder(this).setTitle(created+"에 파일을 다시 첨부할까요?").setMessage("Jira에서 첨부가 실제로 없는지 확인 후 진행하세요.")
                .setNegativeButton("취소",null).setPositiveButton("파일만 첨부",(d,w)->{
                    busy=true;refresh();message("같은 티켓에 파일을 올리는 중…");
                    final String key=created,format=mime;final File file=attachment;final JiraClient c=verifiedClient;
                    io.execute(()->{
                        boolean ok=true;try{c.attach(key,file,format);}catch(Exception e){ok=false;}
                        final boolean done=ok;runOnUiThread(()->{if(isDestroyed())return;busy=false;pendingAttachment=!done;
                            message(done?key+"에 첨부했어요.":key+" 첨부를 확인하지 못했어요.");refresh();});
                    });
                }).show();
    }
    private void newDraft(){
        if(busy)return;
        new AlertDialog.Builder(this).setTitle("새 제보를 시작할까요?").setMessage("현재 작성 내용과 첨부를 지워요. 이미 생성된 Jira 티켓은 그대로예요.")
                .setNegativeButton("취소",null).setPositiveButton("새 제보",(d,w)->{
                    uncertain=false;created="";pendingAttachment=false;discardMedia();
                    observed.setText("");expected.setText("");message("새 제보를 작성하세요.");refresh();
                }).show();
    }
}
