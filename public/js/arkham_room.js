document.addEventListener('DOMContentLoaded', () => {
  const configEl = document.getElementById('room-config');
  if (!configEl) return;

  const roomId = Number(configEl.dataset.roomId);
  const csrfToken = configEl.dataset.csrfToken;
  let lastLogId = Number(configEl.dataset.lastLogId) || 0;

  const logListEl = document.getElementById('dice-log-list');
  const activeCharacterSelect = document.getElementById('active-character-select');
  const skillSelect = document.getElementById('skill-select');
  const rollSelectedSkillBtn = document.getElementById('roll-selected-skill-btn');
  const customDiceForm = document.getElementById('custom-dice-form');
  const customDiceExpressionInput = document.getElementById('custom-dice-expression');

  // サーバーから埋め込まれた自分の参加探索者データを読み込む
  let myRoomCharacters = [];
  const dataEl = document.getElementById('my-room-characters-data');
  if (dataEl) {
    try {
      myRoomCharacters = JSON.parse(dataEl.textContent || '[]');
    } catch (e) {
      console.error('探索者データのパースに失敗しました:', e);
    }
  }

  // ------------------------------
  // 判定ログを一番上に追加（新着が上）
  // ------------------------------
  function prependLog(log) {
    if (!logListEl || !log || !log.id) return;
    if (document.querySelector(`[data-log-id="${log.id}"]`)) return;

    const item = document.createElement('div');
    item.className = 'dice-log-item';
    item.dataset.logId = String(log.id);

    const timeStr = new Date(log.created_at).toLocaleTimeString('ja-JP');
    const timeSpan = document.createElement('span');
    timeSpan.className = 'text-muted';
    timeSpan.style.marginRight = '0.5rem';
    timeSpan.textContent = `[${timeStr}]`;

    const msgSpan = document.createElement('span');
    msgSpan.className = `result-${log.result_label}`;
    msgSpan.textContent = log.message;

    item.appendChild(timeSpan);
    item.appendChild(msgSpan);

    logListEl.prepend(item);

    if (log.id > lastLogId) {
      lastLogId = log.id;
    }
  }

  // ------------------------------
  // 探索者切り替え → 技能プルダウン更新
  // ------------------------------
  function updateSkillSelect() {
    if (!activeCharacterSelect || !skillSelect) return;
    const selectedCharId = Number(activeCharacterSelect.value);
    const char = myRoomCharacters.find((c) => c.id === selectedCharId);

    skillSelect.innerHTML = '';
    if (!char || !Array.isArray(char.skills)) return;

    char.skills.forEach((s) => {
      const total =
        (Number(s.base_value) || 0) +
        (Number(s.job_points) || 0) +
        (Number(s.interest_points) || 0) +
        (Number(s.other_points) || 0);

      const option = document.createElement('option');
      option.value = String(total);
      option.dataset.skillName = s.skill_name;
      option.textContent = `${s.skill_name} (${total}%)`;
      skillSelect.appendChild(option);
    });
  }

  if (activeCharacterSelect) {
    activeCharacterSelect.addEventListener('change', updateSkillSelect);
    updateSkillSelect();
  }

  // ------------------------------
  // 技能判定（CCB）
  // ------------------------------
  if (rollSelectedSkillBtn && skillSelect && activeCharacterSelect) {
    rollSelectedSkillBtn.addEventListener('click', async () => {
      const selectedOption = skillSelect.options[skillSelect.selectedIndex];
      if (!selectedOption) return;

      const skillName = selectedOption.dataset.skillName || '';
      const target = Number(selectedOption.value);
      const characterId = Number(activeCharacterSelect.value) || null;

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
          alert(data.message || 'ダイス判定に失敗しました');
        }
      } catch (err) {
        console.error(err);
        alert('通信エラーが発生しました');
      }
    });
  }

  // ------------------------------
  // 自由ダイス（1d10, 2d6+3 など）
  // ------------------------------
  if (customDiceForm && customDiceExpressionInput) {
    customDiceForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const expression = customDiceExpressionInput.value.trim();
      if (!expression) return;

      const characterId = activeCharacterSelect ? Number(activeCharacterSelect.value) || null : null;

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
          customDiceExpressionInput.value = '';
        } else {
          alert(data.message || '自由ダイスに失敗しました');
        }
      } catch (err) {
        console.error(err);
        alert('通信エラーが発生しました');
      }
    });
  }

  // ------------------------------
  // 自分の探索者の HP / MP / SAN 更新（+ ルーム全員へ通知）
  // ------------------------------
  document.querySelectorAll('.status-update-form').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const characterId = Number(form.dataset.characterId);
      const hpCurrent = Number(form.querySelector('[name="hpCurrent"]').value);
      const mpCurrent = Number(form.querySelector('[name="mpCurrent"]').value);
      const sanCurrent = Number(form.querySelector('[name="sanCurrent"]').value);
      const msgEl = form.querySelector('.status-msg');

      try {
        const res = await fetch(`/api/arkham/characters/${characterId}/status`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrfToken,
          },
          body: JSON.stringify({ roomId, hpCurrent, mpCurrent, sanCurrent }),
        });
        const data = await res.json();
        if (data.status === 'ok') {
          if (msgEl) {
            msgEl.textContent = '更新しました';
            setTimeout(() => {
              msgEl.textContent = '';
            }, 2000);
          }
        } else {
          alert(data.message || 'ステータスの更新に失敗しました');
        }
      } catch (err) {
        console.error(err);
        alert('通信エラーが発生しました');
      }
    });
  });

  // ------------------------------
  // 参加探索者カードを追加（リアルタイム受信）
  // ------------------------------
  function appendParticipantCard(p) {
    const listEl = document.getElementById('participants-list');
    if (!listEl || !p || !p.characterId) return;

    // 既に表示されている探索者は重複追加しない
    if (document.querySelector(`[data-participant-character-id="${p.characterId}"]`)) {
      return;
    }

    // 「まだ参加者がいません。」を消す
    const noMsgEl = document.getElementById('no-participants-msg');
    if (noMsgEl) noMsgEl.remove();

    const card = document.createElement('div');
    card.className = 'stat-box';
    card.dataset.participantCharacterId = String(p.characterId);
    card.style.textAlign = 'left';
    card.style.padding = '0.75rem';

    const header = document.createElement('div');
    header.className = 'flex-between';

    const titleWrap = document.createElement('div');
    const link = document.createElement('a');
    link.href = `/arkham/characters/${p.characterId}`;
    const strong = document.createElement('strong');
    strong.textContent = p.characterName;
    link.appendChild(strong);

    const userSpan = document.createElement('span');
    userSpan.className = 'text-muted';
    userSpan.style.fontSize = '0.78rem';
    userSpan.style.marginLeft = '0.4rem';
    userSpan.textContent = `(${p.displayName})`;

    titleWrap.appendChild(link);
    titleWrap.appendChild(userSpan);
    header.appendChild(titleWrap);

    const statusDiv = document.createElement('div');
    statusDiv.dataset.statusCharacterId = String(p.characterId);
    statusDiv.style.marginTop = '0.35rem';
    statusDiv.style.fontSize = '0.88rem';
    statusDiv.textContent = `HP ${p.hpCurrent}/${p.hpMax} | MP ${p.mpCurrent}/${p.mpMax} | SAN ${p.sanCurrent}`;

    card.appendChild(header);
    card.appendChild(statusDiv);
    listEl.appendChild(card);
  }

  // ------------------------------
  // 参加探索者カードを削除（リアルタイム受信）
  // ------------------------------
  function removeParticipantCard(characterId) {
    const card = document.querySelector(`[data-participant-character-id="${characterId}"]`);
    if (card) {
      card.remove();
    }

    const listEl = document.getElementById('participants-list');
    if (listEl && listEl.children.length === 0 && !document.getElementById('no-participants-msg')) {
      const noMsg = document.createElement('p');
      noMsg.id = 'no-participants-msg';
      noMsg.className = 'text-muted';
      noMsg.textContent = 'まだ参加者がいません。';
      listEl.parentNode.insertBefore(noMsg, listEl);
    }
  }

  // ------------------------------
  // Socket.IO リアルタイム受信
  // ------------------------------
  if (typeof io === 'function') {
    const socket = io();
    socket.emit('joinRoom', roomId);

    socket.on('newDiceLog', (log) => {
      prependLog(log);
    });

    // 他の参加者の HP/MP/SAN をリアルタイム反映
    socket.on('characterStatusUpdated', (data) => {
      const statusEl = document.querySelector(
        `[data-status-character-id="${data.characterId}"]`
      );
      if (statusEl) {
        statusEl.textContent = `HP ${data.hpCurrent}/${data.hpMax} | MP ${data.mpCurrent}/${data.mpMax} | SAN ${data.sanCurrent}`;
      }
    });

    // 新しく追加された探索者をリアルタイム反映
    socket.on('participantAdded', (data) => {
      appendParticipantCard(data);
    });

    // ルームから外された探索者をリアルタイム反映
    socket.on('participantRemoved', (data) => {
      if (data && data.characterId) {
        removeParticipantCard(data.characterId);
      }
    });

    // ルームが削除されたらダッシュボードへ戻す
    socket.on('roomDeleted', () => {
      alert('このルームは作成者によって削除されました。ダッシュボードへ戻ります。');
      window.location.href = '/arkham';
    });
  }

  // ------------------------------
  // フォールバック用ポーリング（3秒ごと）
  // ------------------------------
  setInterval(async () => {
    try {
      const res = await fetch(`/api/arkham/rooms/${roomId}/logs?afterId=${lastLogId}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.status === 'ok' && Array.isArray(data.logs)) {
        data.logs.forEach((log) => prependLog(log));
      }
    } catch (_err) {
      // 通信エラー時は無視して次回リトライ
    }
  }, 3000);
});