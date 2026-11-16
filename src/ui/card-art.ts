/** 원본 네 종의 임시 그림을 공유하고, 나머지는 공통 표식으로 구분합니다. 외부 자산은 사용하지 않습니다. */
export function portrait(id: string, tint: string): string {
  if (!['pikachu', 'bulbasaur', 'charmander', 'squirtle'].includes(id)) {
    return `<svg viewBox="0 0 112 104" aria-hidden="true"><circle cx="56" cy="52" r="35" fill="${tint}" opacity=".2"/><path d="M56 17L88 36V69L56 88 24 69V36Z" fill="${tint}" opacity=".7"/><circle cx="56" cy="52" r="15" fill="#192b35"/><circle cx="56" cy="52" r="6" fill="${tint}"/></svg>`;
  }
  const extra = id === 'pikachu'
    ? '<path d="M35 45L27 6 48 36M64 42L80 7 72 49" fill="currentColor" stroke="#1d292c" stroke-width="3"/><path d="M78 72L95 54 88 48 103 30" fill="none" stroke="currentColor" stroke-width="9"/>'
    : id === 'bulbasaur' ? '<path d="M18 61Q12 24 51 8Q87 20 83 59" fill="#438164"/><path d="M51 8L48 56" stroke="#80b58a" stroke-width="3"/>'
    : id === 'charmander' ? '<path d="M74 83Q101 74 90 57" fill="none" stroke="currentColor" stroke-width="12"/><path d="M84 59L89 30 101 57 94 67Z" fill="#f6c25f"/>'
    : '<ellipse cx="66" cy="65" rx="30" ry="26" fill="#a08d6b" stroke="#e5d5aa" stroke-width="4"/>';
  return `<svg viewBox="0 0 112 104" aria-hidden="true" style="color:${tint}">${extra}<ellipse cx="53" cy="79" rx="25" ry="20" fill="currentColor"/><circle cx="51" cy="53" r="26" fill="currentColor"/><circle cx="41" cy="50" r="3" fill="#1d292c"/><circle cx="62" cy="50" r="3" fill="#1d292c"/><path d="M47 61Q52 65 57 61" fill="none" stroke="#1d292c" stroke-width="2"/>${id === 'pikachu' ? '<circle cx="32" cy="60" r="5" fill="#d67e65"/><circle cx="71" cy="60" r="5" fill="#d67e65"/>' : ''}</svg>`;
}

/** 사용자가 편집한 덱 이름 등을 HTML로 해석하지 않도록 이스케이프합니다. */
export function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
