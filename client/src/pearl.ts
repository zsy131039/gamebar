// 原创的玻璃手柄、浮泡与双色骰子标记，全部为可缩放矢量。
export const pearlLogo = `<svg viewBox="0 0 56 56" aria-hidden="true"><defs>
<radialGradient id="orb" cx=".48" cy=".88" r=".84"><stop stop-color="#d0ffff"/><stop offset=".28" stop-color="#22dcfa"/><stop offset=".69" stop-color="#036cc5"/><stop offset="1" stop-color="#043f84"/></radialGradient>
<linearGradient id="sheen" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".96"/><stop offset="1" stop-color="#fff" stop-opacity=".08"/></linearGradient></defs>
<circle cx="28" cy="28" r="26" fill="url(#orb)" stroke="white" stroke-width="1.75"/>
<ellipse cx="28" cy="15" rx="20" ry="11" fill="url(#sheen)"/>
<g transform="rotate(-18 21 29)"><rect x="11" y="17" width="22" height="22" rx="6" fill="#fbffff"/><g fill="#0085c6"><circle cx="17" cy="23" r="2.3"/><circle cx="26" cy="32" r="2.3"/></g></g>
<g transform="rotate(15 34 31)"><rect x="24" y="23" width="20" height="20" rx="5" stroke="#f4ffff" stroke-width="1.8" fill="#78c922"/><circle cx="34" cy="33" r="3.5" fill="white"/></g></svg>`

export const controller = `<svg class="pearl-pad" viewBox="0 0 600 355" aria-hidden="true">
<defs>
 <linearGradient id="hull" x1=".22" x2=".59" y1="0" y2="1">
 <stop stop-color="#fff"/><stop offset=".32" stop-color="#e3f6ff"/><stop offset=".53" stop-color="#a2c7e1"/><stop offset=".63" stop-color="#badaed"/><stop offset=".89" stop-color="#f0ffff"/><stop offset="1" stop-color="#9cc4e6"/></linearGradient>
 <linearGradient id="rim" x1="0" x2=".1" y1="0" y2="1"><stop stop-color="#d4f1ff"/><stop offset=".3" stop-color="#417ca7"/><stop offset=".85" stop-color="#195484"/><stop offset="1" stop-color="#71c4e9"/></linearGradient>
 <linearGradient id="black" x1=".35" x2=".57" y1="0" y2="1"><stop stop-color="#66859d"/><stop offset=".48" stop-color="#314859"/><stop offset=".49" stop-color="#14283d"/><stop offset="1" stop-color="#2d576d"/></linearGradient>
 <radialGradient id="pad"><stop stop-color="#284356"/><stop offset=".76" stop-color="#132038"/><stop offset=".89" stop-color="#44697e"/><stop offset="1" stop-color="#192842"/></radialGradient>
 <radialGradient id="glow"><stop stop-color="#f2ffff"/><stop offset=".6" stop-color="#85eaff" stop-opacity=".31"/><stop offset="1" stop-color="#68feff" stop-opacity="0"/></radialGradient>
 <radialGradient id="foam" cx=".5" cy=".58" r=".55"><stop stop-color="#c9fcff" stop-opacity=".03"/><stop offset=".68" stop-color="#80fff0" stop-opacity=".24"/><stop offset=".89" stop-color="#e7fbff" stop-opacity=".57"/><stop offset="1" stop-color="#54d9ff" stop-opacity=".02"/></radialGradient>
 <path id="shell-pad" d="M-114 -91C-167 -95 -188 -31 -207 75C-222 161 -173 154 -137 113L-89 56C-53 60 52 60 90 56L138 113C186 163 221 149 207 75C187 -30 171 -95 114 -91Q0 -72 -114 -91"/>
 <g id="thumb"><circle r="45" fill="#86accabb" stroke="#f6ffff" stroke-width="3"/><circle r="38" fill="url(#rim)"/><circle r="31" fill="url(#pad)" stroke="#09243c" stroke-width="3"/><circle cy="-6" r="28" fill="url(#black)" stroke="#718c9c"/><circle cy="-5" r="20" fill="url(#pad)" stroke="#142737"/></g>
 <g id="bead"><circle r="28" fill="url(#foam)" stroke="#c0ffff" stroke-width="1.1"/><ellipse cx="-8" cy="-17" rx="11" ry="5" transform="rotate(-21 -8 -17)" fill="url(#sheen)"/><path d="M3 25q13-2 19-14" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></g>
 <path id="spark" fill="#fff" d="M-21 0Q-1 0 0 -28Q1 0 21 0Q1 1 0 28Q-2 1 -21 0Z"/>
</defs>
<ellipse cx="287" cy="181" rx="292" ry="171" fill="url(#glow)"/>
<g stroke="#e2ffff" stroke-width="1.6" fill="none">
<ellipse cx="292" cy="183" rx="282" ry="88" transform="rotate(-14 292 183)" opacity=".62"/>
<ellipse cx="290" cy="171" rx="258" ry="100" transform="rotate(13 290 171)" opacity=".4"/>
</g>
<use href="#bead" transform="translate(79 104) scale(1.19)"/><use href="#bead" transform="translate(150 45) scale(.4)"/>
<use href="#bead" transform="translate(489 61) scale(.56)"/><use href="#bead" transform="translate(525 205) scale(1.17)"/>
<use href="#bead" transform="translate(62 261) scale(.63)"/><use href="#bead" transform="translate(441 290) scale(.45)"/>
<g transform="translate(288 165) rotate(-10) scale(.94)">
 <g fill="url(#black)" stroke="#e0fbff" stroke-width="2">
 <rect x="-160" y="-99" width="81" height="43" rx="19"/><rect x="79" y="-99" width="81" height="43" rx="19"/></g>
 <use href="#shell-pad" y="12" fill="url(#rim)" stroke="#194265" stroke-width="3"/>
 <use href="#shell-pad" fill="url(#hull)" stroke="#e0f5ff" stroke-width="3"/>
 <path d="M-175 -31Q-154 -100 -102 -88Q0 -73 104 -88Q161 -99 179 -26Q0 -5 -175 -31" fill="url(#sheen)"/>
 <path d="M-189 54Q-170 -58 -139 -74" fill="none" stroke="white" stroke-width="6" opacity=".8" stroke-linecap="round"/>
 <circle cx="-115" cy="-16" r="54" fill="#9abbd66b" stroke="#fcffff" stroke-width="2"/>
 <g transform="translate(-115 -18)"><path fill="url(#black)" stroke="#172f47" stroke-width="3.5" stroke-linejoin="round" d="M-14 -41H14V-14H41V14H14V41H-14V14H-41V-14H-14Z"/>
 <g fill="#adcadd">${[0, 90, 180, 270].map((a) => '<path transform="rotate(' + a + ')" d="M0 -34 6 -26H-6Z"/>').join('')}</g></g>
 <circle cx="116" cy="-16" r="54" fill="#abc9ddb8" stroke="white" stroke-width="2"/>
 ${[
   [116, -47, '#f6a30e'],
   [146, -16, '#f74638'],
   [116, 15, '#7cc92c'],
   [86, -16, '#059ff2'],
 ]
   .map(
     ([x, y, c]) =>
       '<g transform="translate(' +
       x +
       ' ' +
       y +
       ')"><circle cy="2" r="18" fill="#354f66"/><circle cy="-2" r="16" fill="' +
       c +
       '" stroke="#082f523d" stroke-width="2"/><ellipse cy="-9" rx="11" ry="6" fill="url(#sheen)"/><path d="M-9 8Q0 14 9 8" stroke="#ffffff99" stroke-width="2" fill="none"/></g>',
   )
   .join('')}
 <use href="#thumb" x="-52" y="32"/><use href="#thumb" x="52" y="32"/>
 <circle cy="-43" r="24" fill="#5c90b3" stroke="white" stroke-width="2"/><circle cy="-43" r="21" fill="url(#orb)"/>
 <path d="M-10 -37Q0 -57 10 -37M0 -51V-35" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
 <ellipse cy="-54" rx="14" ry="6" fill="url(#sheen)"/>
</g>
<use href="#spark" transform="translate(111 168)"/><use href="#spark" transform="translate(405 60) scale(1.25)"/><use href="#spark" transform="translate(519 269) scale(.6)"/>
<use href="#bead" transform="translate(246 277) scale(.59)"/><use href="#bead" transform="translate(289 306) scale(.22)"/>
</svg>`
