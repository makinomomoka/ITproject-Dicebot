(function () {
  function getNum(id) {
    const el = document.getElementById(id);
    return el ? Number(el.value) || 0 : 0;
  }

  function calcDb(str, siz) {
    const total = str + siz;
    if (total <= 12) return '-1D6';
    if (total <= 16) return '-1D4';
    if (total <= 24) return '±0';
    if (total <= 33) return '+1D4';
    return '+1D6';
  }

  function updateDerived() {
    const str = getNum('stat-str');
    const con = getNum('stat-con');
    const pow = getNum('stat-pow');
    const siz = getNum('stat-siz');
    const intVal = getNum('stat-int');
    const edu = getNum('stat-edu');

    const hpMax = Math.ceil((con + siz) / 2);
    const mpMax = pow;
    const sanInit = pow * 5;
    const ide = intVal * 5;
    const luck = pow * 5;
    const know = edu * 5;
    const db = calcDb(str, siz);
    const indefinite = Math.floor(sanInit * 0.2);
    const jobMax = edu * 20;
    const interestMax = intVal * 10;

    document.getElementById('d-hp-max').textContent = hpMax;
    document.getElementById('d-mp-max').textContent = mpMax;
    document.getElementById('d-san-init').textContent = sanInit;
    document.getElementById('d-ide').textContent = ide;
    document.getElementById('d-luck').textContent = luck;
    document.getElementById('d-know').textContent = know;
    document.getElementById('d-db').textContent = db;
    document.getElementById('d-indefinite').textContent = indefinite;
    document.getElementById('job-points-max').textContent = jobMax;
    document.getElementById('interest-points-max').textContent = interestMax;

    updateSkillTotals(jobMax, interestMax);
  }

  function updateSkillTotals(jobMax, interestMax) {
    let usedJob = 0;
    let usedInterest = 0;

    document.querySelectorAll('.skill-row').forEach((row) => {
      const base = Number(row.querySelector('.skill-base')?.value) || 0;
      const isJob = row.querySelector('.skill-is-job')?.checked || false;
      const jobInput = row.querySelector('.skill-job');
      const intInput = row.querySelector('.skill-interest');
      const otherInput = row.querySelector('.skill-other');

      if (jobInput) {
        jobInput.disabled = !isJob;
        if (!isJob) jobInput.value = '0';
      }

      const job = isJob ? Number(jobInput?.value) || 0 : 0;
      const interest = Number(intInput?.value) || 0;
      const other = Number(otherInput?.value) || 0;

      usedJob += job;
      usedInterest += interest;

      const totalEl = row.querySelector('.skill-total');
      if (totalEl) totalEl.textContent = base + job + interest + other;
    });

    const jobRemEl = document.getElementById('job-points-rem');
    const intRemEl = document.getElementById('interest-points-rem');
    if (jobRemEl) {
      const rem = jobMax - usedJob;
      jobRemEl.textContent = rem;
      jobRemEl.className = rem < 0 ? 'text-danger' : '';
    }
    if (intRemEl) {
      const rem = interestMax - usedInterest;
      intRemEl.textContent = rem;
      intRemEl.className = rem < 0 ? 'text-danger' : '';
    }
  }

  function bindRowEvents(row) {
    row.querySelectorAll('input').forEach((input) => {
      input.addEventListener('input', updateDerived);
      input.addEventListener('change', updateDerived);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.stat-input').forEach((el) => {
      el.addEventListener('input', updateDerived);
    });

    document.querySelectorAll('.skill-row').forEach(bindRowEvents);

    const addBtn = document.getElementById('add-custom-skill-btn');
    const tbody = document.getElementById('skills-tbody');
    if (addBtn && tbody) {
      addBtn.addEventListener('click', () => {
        const idx = document.querySelectorAll('.skill-row').length;
        const tr = document.createElement('tr');
        tr.className = 'skill-row';
        tr.innerHTML = `
          <td>
            <select name="skills[${idx}][category]">
              <option value="戦闘技能">戦闘技能</option>
              <option value="探索技能">探索技能</option>
              <option value="行動技能">行動技能</option>
              <option value="交渉技能">交渉技能</option>
              <option value="知識技能" selected>知識技能</option>
            </select>
          </td>
          <td>
            <input type="text" name="skills[${idx}][skillName]" placeholder="技能名（例: 芸術（絵画））" required>
            <input type="hidden" name="skills[${idx}][isCustom]" value="true">
          </td>
          <td><input type="number" class="skill-base" name="skills[${idx}][baseValue]" value="1" min="0" max="100"></td>
          <td style="text-align:center;"><input type="checkbox" class="skill-is-job" name="skills[${idx}][isJobSkill]"></td>
          <td><input type="number" class="skill-job" name="skills[${idx}][jobPoints]" value="0" min="0" max="99" disabled></td>
          <td><input type="number" class="skill-interest" name="skills[${idx}][interestPoints]" value="0" min="0" max="99"></td>
          <td><input type="number" class="skill-other" name="skills[${idx}][otherPoints]" value="0" min="-99" max="99"></td>
          <td class="skill-total" style="font-weight:700;">1</td>
        `;
        tbody.appendChild(tr);
        bindRowEvents(tr);
        updateDerived();
      });
    }

    updateDerived();
  });
})();