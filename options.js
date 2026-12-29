const input = document.querySelector('input');
const save = document.querySelector('button[type=submit]');
const presets = document.querySelectorAll('#choices button');
const statusText = document.querySelector('output');

function refresh(message = '') {
  for (const button of presets) {
    button.setAttribute(
      'aria-pressed',
      Number(button.value) === input.valueAsNumber,
    );
  }
  statusText.textContent = message;
}

function lock(locked) {
  for (const control of [input, save, ...presets]) control.disabled = locked;
}

lock(true);
readMinutes()
  .then((minutes) => {
    input.value = minutes;
    refresh();
    lock(false);
  })
  .catch(() => refresh('读取失败，请重新打开设置'));

input.addEventListener('input', () => refresh('尚未保存'));
for (const button of presets) {
  button.addEventListener('click', () => {
    input.value = button.value;
    refresh('尚未保存');
  });
}

document.querySelector('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const minutes = input.valueAsNumber;
  if (!validMinutes(minutes)) return;
  lock(true);
  try {
    await chrome.storage.local.set({ minutes });
    refresh('已保存，下次检查时生效');
  } catch {
    refresh('保存失败，请重试');
  } finally {
    lock(false);
  }
});
