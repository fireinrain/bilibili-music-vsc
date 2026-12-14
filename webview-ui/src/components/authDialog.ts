import { html } from '../i18nHtml';
import type { AuthQrView } from '../../../shared/protocol';
import { IconButton } from './common';

export function AuthDialog(props: { auth: AuthQrView; onClose: () => void }) {
  return html`<div class="fixed inset-0 z-30 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
    <section
      class="max-h-[90vh] w-[min(320px,100%)] overflow-y-auto rounded-lg border border-line bg-raised p-3 shadow-2xl"
      role="dialog"
      aria-modal="true"
      aria-label="扫码登录"
    >
      <header class="my-2.5 mb-1.5 flex items-center justify-between gap-2">
        <h2 class="m-0 text-[11px] font-semibold uppercase tracking-wider text-muted">扫码登录</h2>
        <${IconButton} icon="close" title="关闭" onClick=${props.onClose} />
      </header>
      <img
        class="mx-auto my-2 block w-[220px] max-w-full rounded-md bg-white p-2"
        src=${props.auth.svgDataUrl}
        alt="B 站登录二维码"
      />
      <p class="my-1 text-[11px] leading-relaxed text-muted">${props.auth.message}</p>
      <p class="my-1 text-[11px] leading-relaxed text-muted">
        使用 Bilibili 客户端扫码并在手机上确认。
      </p>
    </section>
  </div>`;
}
