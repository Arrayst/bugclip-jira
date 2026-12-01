document.getElementById('order').onclick=()=>{document.getElementById('result').textContent='샘플 오류: 주문 확인이 지연되었습니다 (DEMO_TIMEOUT).';};
// A localhost-only request so the network summary also has a sample failure.
document.getElementById('order').addEventListener('click',()=>{
  void fetch('bugclip-intentionally-missing.json',{cache:'no-store'}).catch(()=>{});
});
