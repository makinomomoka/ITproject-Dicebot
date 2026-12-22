(function () {
  document.addEventListener('DOMContentLoaded', () => {
    const config = document.getElementById('room-config');
    if (!config) return;

    const roomId = Number(config.dataset.roomId);
    const csrfToken = config.dataset.csrfToken;
    const characterId = config.dataset.characterId ? Number(config.dataset.characterId) : null;
    const logList = document.getElementById('dice-log-list');

    let lastLogId = Number(config.dataset.lastLogId) || 0;
    const seenIds = new Set();

    document.querySelectorAll('.dice-log-item[data-log-id]').forEach((el) => {
      const id = Number(el.dataset.logId);
      if (id > 0) seenIds.add(id);
    });

    function appendLog(log) {
      if (!log || seenIds.has(log.id)) return;
      seenIds.add(log.id);
      if (log.id > lastLogId) lastLogId = log.id;

      const div = document.createElement('div');
      div.className = 'dice-log-item';
      div.dataset.logId = String(log.id);

      const time = new Date(log.created_at).toLocaleTimeString('ja-JP');
      const resultSpan = document.createElement('span');
      resultSpan.className = `result-${log.result_label}`;
      resultSpan.textContent = log.message;

      const timeSpan = document.createElement('span');
      timeSpan.className = 'text-muted';
      timeSpan.style.marginRight = '0.5rem';
      timeSpan.textContent = `[${time}]`;

      div.appendChild(timeSpan);
      div.appendChild(resultSpan);
      logList.appendChild(div);
      logList.scrollTop = logList.scrollHeight;
    }

    async function rollSkill(skillName, target) {
      try {
        const res = await fetch(`/api/arkham/rooms/${roomId}/dice`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrfToken,
          },
          body: JSON.stringify({ skillName, target, characterId }),
        });
        const data = await res.json();
        if (data.status === 'ok' && data.log) {
          appendLog(data.log);
        } else {
          alert(data.message || '判定に失敗しました');
        }
      } catch (err) {
        console.error(err);
        alert('通信エラーが発生しました');
      }
    }

    document.querySelectorAll('.roll-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const skillName = btn.dataset.skillName;
        const target = Number(btn.dataset.target);
        rollSkill(skillName, target);
      });
    });

    const manualForm = document.getElementById('manual-roll-form');
    if (manualForm) {
      manualForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const skillName = document.getElementById('manual-skill-name').value.trim();
        const target = Number(document.getElementById('manual-target').value);
        if (!skillName || !Number.isFinite(target)) return;
        rollSkill(skillName, target);
      });
    }

    // Socket.IO（ローカル実行時に有効）
    if (typeof io === 'function') {
      const socket = io();
      socket.emit('joinRoom', roomId);
      socket.on('newDiceLog', (log) => appendLog(log));
    }

    // 3秒ポーリング（Vercel等のサーバーレス環境でも確実に同期）
    setInterval(async () => {
      try {
        const res = await fetch(`/api/arkham/rooms/${roomId}/logs?afterId=${lastLogId}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.status === 'ok' && Array.isArray(data.logs)) {
          data.logs.forEach(appendLog);
        }
      } catch (_err) {
        // ポーリング一時エラーは無視して次回再試行
      }
    }, 3000);
  });
})();