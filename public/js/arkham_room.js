(function () {
  document.addEventListener('DOMContentLoaded', () => {
    const config = document.getElementById('room-config');
    if (!config) return;

    const roomId = Number(config.dataset.roomId);
    const csrfToken = config.dataset.csrfToken;
    const logList = document.getElementById('dice-log-list');

    let lastLogId = Number(config.dataset.lastLogId) || 0;
    const seenIds = new Set();

    document.querySelectorAll('.dice-log-item[data-log-id]').forEach((el) => {
      const id = Number(el.dataset.logId);
      if (id > 0) seenIds.add(id);
    });

    // ログは新しいものを上に表示（prepend）
    function prependLog(log) {
      if (!log || seenIds.has(log.id)) return;
      seenIds.add(log.id);
      if (log.id > lastLogId) lastLogId = log.id;

      const div = document.createElement('div');
      div.className = 'dice-log-item';
      div.dataset.logId = String(log.id);

      const time = new Date(log.created_at).toLocaleTimeString('ja-JP');
      const timeSpan = document.createElement('span');
      timeSpan.className = 'text-muted';
      timeSpan.style.marginRight = '0.5rem';
      timeSpan.textContent = `[${time}]`;

      const resultSpan = document.createElement('span');
      resultSpan.className = `result-${log.result_label || '通常'}`;
      resultSpan.textContent = log.message;

      div.appendChild(timeSpan);
      div.appendChild(resultSpan);
      logList.prepend(div);
    }

    // 複数探索者 → 技能プルダウン連動
    const charsDataEl = document.getElementById('my-room-characters-data');
    const myRoomCharacters = charsDataEl ? JSON.parse(charsDataEl.textContent || '[]') : [];
    const charSelect = document.getElementById('active-character-select');
    const skillSelect = document.getElementById('skill-select');
    const rollSkillBtn = document.getElementById('roll-selected-skill-btn');

    function populateSkills() {
      if (!charSelect || !skillSelect) return;
      const selectedId = Number(charSelect.value);
      const character = myRoomCharacters.find((c) => c.id === selectedId);
      skillSelect.innerHTML = '';

      if (!character || !Array.isArray(character.skills)) return;
      character.skills.forEach((s) => {
        const total =
          (s.base_value || 0) +
          (s.job_points || 0) +
          (s.interest_points || 0) +
          (s.other_points || 0);
        const opt = document.createElement('option');
        opt.value = String(total);
        opt.dataset.skillName = s.skill_name;
        opt.textContent = `${s.skill_name} (${total})`;
        skillSelect.appendChild(opt);
      });
    }

    if (charSelect) {
      charSelect.addEventListener('change', populateSkills);
      populateSkills();
    }

    // CCB技能判定
    if (rollSkillBtn && skillSelect) {
      rollSkillBtn.addEventListener('click', async () => {
        const opt = skillSelect.options[skillSelect.selectedIndex];
        if (!opt) return;

        const skillName = opt.dataset.skillName;
        const target = Number(opt.value);
        const characterId = charSelect ? Number(charSelect.value) : null;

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
            prependLog(data.log);
          } else {
            alert(data.message || '判定に失敗しました');
          }
        } catch (err) {
          console.error(err);
          alert('通信エラーが発生しました');
        }
      });
    }

    // 自由ダイス（1d10, 2d6+3 など）
    const customDiceForm = document.getElementById('custom-dice-form');
    if (customDiceForm) {
      customDiceForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const expression = document.getElementById('custom-dice-expression').value.trim();
        const characterId = charSelect ? Number(charSelect.value) : null;
        if (!expression) return;

        try {
          const res = await fetch(`/api/arkham/rooms/${roomId}/custom-dice`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': csrfToken,
            },
            body: JSON.stringify({ expression, characterId }),
          });
          const data = await res.json();
          if (data.status === 'ok' && data.log) {
            prependLog(data.log);
          } else {
            alert(data.message || 'ダイス判定に失敗しました');
          }
        } catch (err) {
          console.error(err);
          alert('通信エラーが発生しました');
        }
      });
    }

    // HP / MP / SAN 自由操作（自分の探索者のみ）
    document.querySelectorAll('.status-update-form').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const characterId = Number(form.dataset.characterId);
        const msgEl = form.querySelector('.status-msg');
        const hpCurrent = Number(form.querySelector('input[name="hpCurrent"]').value);
        const mpCurrent = Number(form.querySelector('input[name="mpCurrent"]').value);
        const sanCurrent = Number(form.querySelector('input[name="sanCurrent"]').value);

        try {
          const res = await fetch(`/api/arkham/characters/${characterId}/status`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': csrfToken,
            },
            body: JSON.stringify({ hpCurrent, mpCurrent, sanCurrent }),
          });
          const data = await res.json();
          if (data.status === 'ok') {
            if (msgEl) {
              msgEl.textContent = '更新しました';
              setTimeout(() => (msgEl.textContent = ''), 2000);
            }
          } else {
            alert(data.message || '更新に失敗しました');
          }
        } catch (err) {
          console.error(err);
          alert('通信エラーが発生しました');
        }
      });
    });

    // Socket.IO（ローカル時）
    if (typeof io === 'function') {
      const socket = io();
      socket.emit('joinRoom', roomId);
      socket.on('newDiceLog', (log) => prependLog(log));
    }

    // 3秒ポーリング
    setInterval(async () => {
      try {
        const res = await fetch(`/api/arkham/rooms/${roomId}/logs?afterId=${lastLogId}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.status === 'ok' && Array.isArray(data.logs)) {
          data.logs.forEach(prependLog);
        }
      } catch (_err) {
        // 次回再試行
      }
    }, 3000);
  });
})();