function enqueueCmd(cmd, extra = [], opts = {}) {
  const { priority = false, quiet = false, coalesce = true, noYield = false, tag = '' } = opts;
  return new Promise((resolve, reject) => {
    if (!state.connected && !state.demo) {
      if (!quiet) log('Chưa kết nối sò lạnh!');
      return reject(new Error('Chưa kết nối'));
    }
    if (!priority && txQueue.some(x => !x.priority && x.cmd === cmd)) return resolve(false);
    if (tag === 'show') {
      for (let i = txQueue.length - 1; i >= 0; i--) {
        if (txQueue[i].tag === 'show') { txQueue[i].resolve(false); txQueue.splice(i, 1); }
      }
    } else if (priority && coalesce && (cmd === 0xB5 || cmd === 0xB6 || cmd === 0xB7)) {
      for (let i = txQueue.length - 1; i >= 0; i--) {
        if (txQueue[i].priority && txQueue[i].cmd === cmd && txQueue[i].tag !== 'show') {
          txQueue[i].resolve(false); txQueue.splice(i, 1);
        }
      }
    }
    if (priority && !noYield && cmd !== 0xB1 && cmd !== 0xB9) pollYieldUntil = Date.now() + 600;
    const item = { cmd, extra, priority, quiet, tag, resolve, reject };
    if (priority) {
      const idx = txQueue.findIndex(x => !x.priority);
      if (idx === -1) txQueue.push(item); else txQueue.splice(idx, 0, item);
    } else txQueue.push(item);
    updateMetaStrip();
    drainQueue();
  });
}
