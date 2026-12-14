import { render } from 'preact';
import { html } from 'htm/preact';
import { App } from './components/app';

const root = document.getElementById('app');
if (!root) {
  throw new Error('Missing #app root element');
}

render(html`<${App} />`, root);
