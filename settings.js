function validMinutes(value) {
  return Number.isInteger(value) && value >= 1 && value <= 1440;
}

async function readMinutes() {
  const { minutes } = await chrome.storage.local.get('minutes');
  return validMinutes(minutes) ? minutes : 5;
}
