export function fitEditorTextarea(textarea: HTMLTextAreaElement, editor: HTMLElement) {
  // 临时收起输入框会让外层的滚动位置归零。
  const { scrollTop } = editor;
  textarea.style.height = 'auto';
  if (textarea.scrollHeight <= textarea.clientHeight) return;

  // 输入框使用 border-box，而 scrollHeight 不包含边框。
  const borderHeight = textarea.offsetHeight - textarea.clientHeight;
  textarea.style.height = `${textarea.scrollHeight + borderHeight}px`;

  // 外层滚动条占用宽度后，原本能放下的文字可能换到下一行。
  if (textarea.scrollHeight > textarea.clientHeight) {
    textarea.style.height = `${textarea.scrollHeight + borderHeight}px`;
  }
  if (scrollTop > 0) editor.scrollTo({ top: scrollTop, behavior: 'instant' });
}
