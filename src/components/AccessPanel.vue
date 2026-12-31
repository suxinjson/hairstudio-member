<template>
  <div class="access-panel">
    <div class="access-brand">
      <h1 class="access-wordmark"><span><CreditCard :size="24" aria-hidden="true" /></span>会员管家</h1>
      <p>{{ section }}</p>
      <svg class="access-art" viewBox="0 0 420 320" fill="none" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="jade" x2="1" y2="1">
            <stop stop-color="#b3f1d8"/><stop offset=".6" stop-color="#66d2b9"/><stop offset="1" stop-color="#29a99b"/>
          </linearGradient>
          <linearGradient id="silk" x2=".9" y2=".6"><stop stop-color="#fff7d8"/><stop offset="1" stop-color="#e5bb77"/></linearGradient>
          <clipPath id="card-edge"><rect width="268" height="166" rx="17"/></clipPath>
        </defs>
        <g transform="translate(100 30) rotate(12)">
          <rect width="268" height="166" rx="17" fill="url(#silk)"/>
          <path d="M0 29h268v30H0z" fill="#916635" opacity=".32"/>
        </g>
        <g transform="translate(50 112) rotate(-10)">
          <rect width="268" height="166" rx="17" fill="url(#jade)" stroke="#d4ffef"/>
          <g clip-path="url(#card-edge)" stroke="#ecfff2" stroke-width=".8" opacity=".65">
            <path v-for="i in 28" :key="i" :d="'M' + (30 + i * 4) + ' 188 Q' + (240 - i * 4) + ' 110 181 56 T300 ' + (i * 5 - 80)" />
          </g>
          <text x="22" y="34" font-size="13" font-family="Arial, sans-serif" font-weight="700" letter-spacing="3" fill="#104f45">MEMBER</text>
          <rect x="22" y="65" width="36" height="27" rx="6" fill="url(#silk)" stroke="#c7a263"/>
          <path d="M22 74h9l4-4h10l4 4h9M22 83h9l4 4h10l4-4h9M35 65v5m10 0v-5M35 87v5m10-5v5M31 74v9m18 0v-9" stroke="#b69658"/>
          <g stroke="#105f54" stroke-linecap="round" stroke-width="2"><path d="M228 22q9 10 0 20m-5-17q6 7 0 14m-5-11q3 4 0 8"/></g>
          <g fill="#105f54"><circle v-for="i in 12" :key="i" :cx="14 + i * 9 + Math.floor((i - 1) / 4) * 12" cy="133" r="2.4"/></g>
        </g>
      </svg>
    </div>
    <div class="access-form"><slot /></div>
  </div>
</template>

<script setup>
import { CreditCard } from 'lucide-vue-next';
defineProps({ section: { type: String, required: true } });
</script>

<style>
.access-screen, .app-shell .cashier-content.access-screen {
  display: grid; place-items: center; min-height: 100vh; min-height: 100dvh; width: 100%; max-width: none;
  padding: calc(32px + var(--safe-top, 0px)) 24px calc(32px + var(--safe-bottom, 0px));
  background: radial-gradient(ellipse at 0 0, #dbede6, transparent 58%), radial-gradient(ellipse at 100% 100%, #e3f0ef, transparent 54%), #f6f8f6;
}
.access-panel {
  display: grid; grid-template-columns: 44% minmax(0,1fr); width: min(900px,100%); min-width: 0;
  background: white; overflow: hidden; border-radius: 26px;
  box-shadow: 0 25px 70px -22px #164f4233, 0 2px 5px #153b3210; border: 1px solid #183f3510;
}
.access-brand {
  position: relative; min-height: 494px; overflow: hidden; padding: 54px 44px; color: white;
  background: radial-gradient(ellipse at 100% 100%, #138576, transparent 78%), linear-gradient(125deg,#0e463e,#08574c);
}
.access-brand::before {
  content: ""; position: absolute; inset: 0; background: repeating-radial-gradient(ellipse 95% 75% at 99% 107%, transparent 0 15px, #a3ffe71f 16px, transparent 17px);
  mask-image: linear-gradient(transparent 10%, black 90%);
}
.access-wordmark { margin: 0; color: inherit; display: flex; align-items: center; gap: 12px; font-size: 25px; font-weight: 750; letter-spacing: .05em; }
.access-wordmark span { display: grid; place-items: center; width: 43px; height: 43px; color: #c6ffec; border: 1px solid #c6ffec44; background: #ffffff12; border-radius: 13px; }
.access-brand p { margin: 14px 0 0 2px; font-size: 15px; color: #c3eae1; letter-spacing: .12em; }
.access-art { position: absolute; width: 96%; left: 2%; bottom: 8%; filter: drop-shadow(0 17px 14px #022e2859); }
.access-form { min-width: 0; padding: 50px clamp(32px, 5vw, 64px); align-self: center; }
.access-form .auth-panel.book-panel { background: none; margin: 0; padding: 0; border: none; box-shadow: none; max-width: none; border-radius: 0; }
.access-form .auth-panel + .auth-panel { margin-top: 24px; padding-top: 20px; border-top: 1px solid #e2ebe7; }
.access-form h2 { color: #122f2b; font-size: 25px; line-height: 1.35; font-weight: 750; margin: 0 0 10px; }
.access-form form.auth-panel { gap: 20px; }
.access-form .auth-panel label, .access-form form > div > label { color: #344c48; font-size: 14px; font-weight: 600; }
.access-form form.auth-panel label { gap: 8px; }
.access-form form.auth-panel input:not([type="checkbox"]), .access-form form input.access-input {
  height: 48px; font-size: 16px; font-weight: 450; background: #f9fbfa; border: 1px solid #cfdcd8; border-radius: 11px; padding-inline-start: 14px;
}
.access-form input::placeholder { color: #758681; font-size: 14px; }
.access-form form.auth-panel input:focus, .access-form form input.access-input:focus { border-color: #13816c; box-shadow: 0 0 0 3px #167c681c; background: white; outline: none; }
.access-form form .book-actions { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; }
.access-form form.auth-panel button.book-primary, .access-form form button.access-submit {
  width: 100%; min-height: 48px; background: #087862; box-shadow: 0 4px 12px #06725820;
  font-size: 16px; font-weight: 700; border-radius: 11px; color: white;
}
.access-form form.auth-panel button.book-primary:hover:not(:disabled), .access-form form button.access-submit:hover:not(:disabled) { background: #065f50; }
.access-form > [role="alert"] { margin-bottom: 16px; font-size: 14px; }
.access-links { margin-top: 24px; padding-top: 18px; border-top: 1px solid #e4ebe8; font-size: 13px; color: #586e69; }
.access-links a { color: #096e5b; font-weight: 650; text-decoration: underline; text-underline-offset: 4px; margin-left: 6px; }
@media (max-width: 800px) {
  .access-screen, .app-shell .cashier-content.access-screen { padding: calc(22px + var(--safe-top, 0px)) 16px calc(22px + var(--safe-bottom, 0px)); }
  .access-panel { grid-template-columns: minmax(0,1fr); max-width: 460px; border-radius: 20px; }
  .access-brand { padding: 24px; min-height: 126px; }
  .access-brand p { margin-top: 8px; font-size: 13px; }
  .access-wordmark { font-size: 20px; gap: 9px; }
  .access-wordmark span { width: 35px; height: 35px; border-radius: 10px; }
  .access-art { left: auto; right: -7%; bottom: -17%; width: 52%; max-width: 200px; }
  .access-form { padding: 28px 24px 24px; }
  .access-form h2 { font-size: 22px; margin-bottom: 2px; }
  .access-form form.auth-panel { gap: 16px; }
  .access-form .access-links { margin-top: 16px; padding-top: 10px; }
}
@media (max-height: 650px) and (max-width: 800px) {
  .access-brand { padding: 14px 20px; min-height: 86px; }
  .access-art { width: 42%; bottom: -30%; }
  .access-form { padding: 20px; }
}
</style>
