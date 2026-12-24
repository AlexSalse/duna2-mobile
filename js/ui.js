// Interface 2026: controles touch/mouse, dificuldade graduada, HUD AAA, objetivo dinâmico e loop principal

let game = null;
let selectedHouseId = 'atreides';
let selectedDifficulty = 'commander';
let selectedMapSize = 64;
let currentTab = 'buildings';
let iconCache = {};
let toastTimer = null;
let toastIsUrgent = false;
let rafId = null;
let lastFrame = 0;

const $ = (id) => document.getElementById(id);

function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  $(id).classList.add('active');
}

// ===== SELETOR GRADUADO DE DIFICULDADE & MAPA =====
document.querySelectorAll('#diff-pills .seg-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    SFX.unlock();
    SFX.select();
    selectedDifficulty = btn.dataset.diff;
    document.querySelectorAll('#diff-pills .seg-pill').forEach((b) => b.classList.toggle('active', b === btn));
    const cfg = DIFFICULTIES[selectedDifficulty];
    if (cfg) {
      $('diff-tag').textContent = cfg.tag;
      $('diff-desc').textContent = cfg.desc;
    }
  });
});

document.querySelectorAll('#map-pills .seg-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    SFX.unlock();
    SFX.select();
    selectedMapSize = parseInt(btn.dataset.map, 10);
    document.querySelectorAll('#map-pills .seg-pill').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

// ===== TELA 1 -> TELA 2 (BRIEFING RÁPIDO) =====
document.querySelectorAll('.house-card').forEach((card) => {
  card.addEventListener('click', () => {
    SFX.unlock();
    SFX.select();
    selectedHouseId = card.dataset.house;
    const h = HOUSES[selectedHouseId];
    const cfg = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.commander;
    $('briefing-portrait').src = h.portrait;
    $('briefing-house-title').textContent = h.name.toUpperCase();
    $('briefing-quote').textContent = h.quote;
    $('briefing-orders').textContent = h.orders;
    $('briefing-diff-badge').textContent = `${cfg.label} • ${cfg.tag}`;
    showScreen('screen-briefing');
  });
});

$('btn-back-house').addEventListener('click', () => {
  SFX.select();
  showScreen('screen-title');
});

$('btn-start-battle').addEventListener('click', () => {
  SFX.unlock();
  SFX.order();
  startGame();
});

// ===== INICIALIZAÇÃO DA PARTIDA =====
function startGame() {
  iconCache = {};
  showScreen('screen-game');
  resizeCanvas();

  game = new GameEngine(selectedHouseId, selectedDifficulty, selectedMapSize, {
    onToast: showToast,
    onBuildReady: () => renderBuildGrid(),
    onEnd: showEndModal,
  });

  $('toast-portrait').src = HOUSES[selectedHouseId].portrait;
  $('modal-pause').classList.add('hidden');
  $('modal-end').classList.add('hidden');
  $('place-banner').classList.add('hidden');
  $('super-banner').classList.add('hidden');
  $('btn-speed').textContent = '1×';

  currentTab = 'buildings';
  updateTabButtons();
  renderBuildGrid();
  updateDockMode();
  showToast(
    selectedDifficulty === 'recruit'
      ? 'Modo Recruta ativo: sua Refinaria e Carryall já estão colhendo Especiaria!'
      : 'Base operacional! Expanda sua economia e prepare suas defesas.'
  );

  if (rafId) cancelAnimationFrame(rafId);
  lastFrame = performance.now();
  rafId = requestAnimationFrame(gameLoop);
}

function gameLoop(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  if (game) {
    game.update(dt);
    game.render($('game-canvas'), $('minimap-canvas'));
    updateHUD();
  }
  rafId = requestAnimationFrame(gameLoop);
}

function resizeCanvas() {
  const wrap = $('viewport-wrap');
  const canvas = $('game-canvas');
  if (!wrap || !canvas) return;
  canvas.width = wrap.clientWidth;
  canvas.height = wrap.clientHeight;
}
window.addEventListener('resize', resizeCanvas);

// ===== HUD, OBJETIVO DINÂMICO & PAINÉIS =====
function computeObjectiveText() {
  const myB = game.buildings.filter((b) => b.team === 0 && b.hp > 0);
  const has = (t) => myB.some((b) => b.type === t);
  if (game.buildQueue?.ready) {
    return `✅ ${BUILDINGS[game.buildQueue.id].name} pronto!`;
  }
  if (game.teams[0].power < 0) return '⚡ Energia baixa! Construa outra Usina Eólica';
  if (!has('windtrap')) return '🎯 Construa uma Usina Eólica (⚡ Energia)';
  if (!has('refinery')) return '🎯 Construa uma Refinaria para colher Especiaria';
  if (!has('barracks') && !has('light_factory')) return '🎯 Construa um Quartel ou Fábrica Leve';
  const army = game.units.filter((u) => u.team === 0 && u.hp > 0 && !u.isHarvester).length;
  if (army < 5) return '🎯 Treine tropas na aba 🛡 Tropas para defender sua base';
  if (!has('radar')) return '🎯 Construa o Posto Radar para ativar o Minimapa';
  return `⚔ Destrua a base da ${game.teams[1].house.name}`;
}

function updateHUD() {
  const t0 = game.teams[0];
  $('hud-credits').textContent = Math.floor(t0.credits);
  $('hud-capacity').textContent = `/${t0.storage}`;

  const pwrPct = t0.powerUse === 0 ? 100 : Math.min(100, Math.round((t0.powerProd / Math.max(1, t0.powerUse)) * 100));
  const bar = $('hud-power-bar');
  bar.style.width = `${pwrPct}%`;
  bar.style.background = t0.power >= 0 ? '#42db7c' : '#eb4a3e';
  $('hud-power-text').textContent = `${t0.powerProd}/${t0.powerUse}`;

  const mins = String(Math.floor(game.elapsed / 60)).padStart(2, '0');
  const secs = String(Math.floor(game.elapsed % 60)).padStart(2, '0');
  $('hud-timer').textContent = `${mins}:${secs}`;

  // Radar offline/online
  $('minimap-offline').classList.toggle('hidden', game.hasRadarPowered(0));

  // Objetivo dinâmico + botão 1-toque de posicionar
  $('objective-text').textContent = computeObjectiveText();
  const qpBtn = $('btn-quick-place');
  const showQuick = !!(game.buildQueue?.ready && !game.placingBuilding);
  qpBtn.classList.toggle('hidden', !showQuick);

  updateBuildProgress();
  updateSelectedBuildingBar();
  updateSelectedUnitsBar();
}

$('btn-quick-place').addEventListener('click', () => {
  if (game && game.buildQueue?.ready) {
    enterPlaceMode(game.buildQueue.id);
  }
});

$('mentat-toast').addEventListener('click', () => {
  if (game && toastIsUrgent && game.lastAttackPos) {
    game.cam.x = game.lastAttackPos.x * TILE_SIZE;
    game.cam.y = game.lastAttackPos.y * TILE_SIZE;
    clampCamera();
    SFX.select();
  }
});

function showToast(msg, urgent = false) {
  const el = $('mentat-toast');
  toastIsUrgent = urgent;
  $('toast-msg').textContent = msg;
  el.style.borderColor = urgent ? '#ff5247' : '#f2b84b';
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), urgent ? 4800 : 3400);
}

// ===== TABS E GRADE DE CONSTRUÇÃO =====
document.querySelectorAll('.dock-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    currentTab = btn.dataset.tab;
    updateTabButtons();
    renderBuildGrid();
  });
});

function updateTabButtons() {
  document.querySelectorAll('.dock-tab').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === currentTab);
  });
}

function getCachedIcon(kind, id) {
  return createIconElement(kind, id, HOUSES[selectedHouseId]);
}

function renderBuildGrid() {
  if (!game) return;
  const grid = $('build-grid');
  grid.innerHTML = '';

  if (currentTab === 'buildings') {
    for (const id of BUILDING_ORDER) {
      const def = BUILDINGS[id];
      const check = game.canBuildBuilding(id);
      const card = document.createElement('button');
      card.className = 'build-card' + (!check.ok ? ' disabled' : '');
      card.dataset.kind = 'building';
      card.dataset.id = id;

      const icon = getCachedIcon('building', id);
      card.appendChild(icon);

      const name = document.createElement('div');
      name.className = 'bc-name';
      name.textContent = def.name;
      card.appendChild(name);

      const cost = document.createElement('div');
      cost.className = 'bc-cost';
      cost.textContent = `₡${def.cost}`;
      card.appendChild(cost);

      const prog = document.createElement('div');
      prog.className = 'bc-prog';
      prog.style.transform = 'scaleY(0)';
      card.appendChild(prog);

      card.addEventListener('click', () => {
        if (game.buildQueue && game.buildQueue.id === id && game.buildQueue.ready) {
          enterPlaceMode(id);
        } else {
          game.startBuildBuilding(id);
          renderBuildGrid();
        }
      });
      grid.appendChild(card);
    }
  } else if (currentTab === 'units') {
    for (const id of UNIT_ORDER) {
      const def = UNITS[id];
      const check = game.canBuildUnit(id);
      if (check.hidden) continue;

      const card = document.createElement('button');
      card.className = 'build-card' + (!check.ok ? ' disabled' : '');
      card.dataset.kind = 'unit';
      card.dataset.id = id;

      const icon = getCachedIcon('unit', id);
      card.appendChild(icon);

      const name = document.createElement('div');
      name.className = 'bc-name';
      name.textContent = def.name;
      card.appendChild(name);

      const costVal = Math.round(def.cost * game.teams[0].house.bonuses.cost);
      const cost = document.createElement('div');
      cost.className = 'bc-cost';
      cost.textContent = `₡${costVal}`;
      card.appendChild(cost);

      const prog = document.createElement('div');
      prog.className = 'bc-prog';
      prog.style.transform = 'scaleY(0)';
      card.appendChild(prog);

      card.addEventListener('click', () => {
        game.startBuildUnit(id);
        renderBuildGrid();
      });
      grid.appendChild(card);
    }
  } else if (currentTab === 'special') {
    const hasPalace = game.buildings.some((b) => b.team === 0 && b.hp > 0 && b.type === 'palace');
    const sw = game.teams[0].house.superweapon;

    const card = document.createElement('button');
    card.className = 'build-card' + (!hasPalace || game.teams[0].superCd > 0 ? ' disabled' : ' ready');
    card.style.width = '180px';
    card.style.minWidth = '180px';

    const title = document.createElement('div');
    title.className = 'bc-name';
    title.style.fontSize = '12px';
    title.textContent = `☢ ${sw.name}`;
    card.appendChild(title);

    const desc = document.createElement('div');
    desc.style.fontSize = '10px';
    desc.style.color = '#c7b294';
    desc.style.textAlign = 'center';
    desc.textContent = hasPalace
      ? game.teams[0].superCd > 0
        ? `Recarregando: ${Math.ceil(game.teams[0].superCd)}s`
        : 'PRONTO! Toque para lançar'
      : 'Construa o Palácio (Nv 3)';
    card.appendChild(desc);

    card.addEventListener('click', () => {
      if (!hasPalace) return game.notify('Construa o Palácio primeiro!');
      if (game.teams[0].superCd > 0) return;
      game.targetingSuper = true;
      $('super-banner').classList.remove('hidden');
      $('super-text').textContent = `Toque no mapa para lançar ${sw.name}!`;
    });
    grid.appendChild(card);
  }
}

function updateBuildProgress() {
  const cards = document.querySelectorAll('#build-grid .build-card');
  cards.forEach((card) => {
    const kind = card.dataset.kind;
    const id = card.dataset.id;
    const prog = card.querySelector('.bc-prog');
    if (!prog) return;

    let badge = card.querySelector('.bc-badge');
    if (kind === 'building' && game.buildQueue && game.buildQueue.id === id) {
      const ratio = game.buildQueue.progress / game.buildQueue.total;
      prog.style.transform = `scaleY(${Math.min(1, ratio)})`;
      card.classList.toggle('ready', game.buildQueue.ready);
    } else if (kind === 'unit' && game.unitQueues.length > 0) {
      const count = game.unitQueues.filter((q) => q.id === id).length;
      if (count > 0) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'bc-badge';
          card.appendChild(badge);
        }
        badge.textContent = `×${count}`;
        if (game.unitQueues[0].id === id) {
          const ratio = game.unitQueues[0].progress / game.unitQueues[0].total;
          prog.style.transform = `scaleY(${Math.min(1, ratio)})`;
        } else {
          prog.style.transform = 'scaleY(0)';
        }
      } else {
        if (badge) badge.remove();
        prog.style.transform = 'scaleY(0)';
      }
    } else {
      if (badge) badge.remove();
      prog.style.transform = 'scaleY(0)';
      card.classList.remove('ready');
    }
  });
}

function enterPlaceMode(id) {
  game.placingBuilding = id;
  $('place-banner').classList.remove('hidden');
  $('place-text').textContent = `Toque na ROCHA para posicionar ${BUILDINGS[id].name}`;
}

$('btn-cancel-place').addEventListener('click', () => {
  if (!game) return;
  game.placingBuilding = null;
  $('place-banner').classList.add('hidden');
});

$('btn-cancel-super').addEventListener('click', () => {
  if (!game) return;
  game.targetingSuper = false;
  $('super-banner').classList.add('hidden');
});

// ===== EDIFÍCIO / UNIDADES SELECIONADAS =====
let settingRally = false;

function updateSelectedBuildingBar() {
  const bar = $('selected-bldg-bar');
  const b = game.selectedBuilding;
  if (!b || b.hp <= 0 || b.team !== 0) {
    bar.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');
  $('sel-bldg-name').textContent = BUILDINGS[b.type].name + (b.type === 'conyard' ? ` Nv${game.teams[0].techLevel}` : '');
  $('sel-bldg-hp').textContent = `${Math.round((b.hp / b.maxHp) * 100)}%`;

  const upgBtn = $('btn-bldg-upgrade');
  if (b.type === 'conyard' && game.teams[0].techLevel < 3) {
    const cost = game.teams[0].techLevel === 1 ? 450 : 750;
    upgBtn.textContent = `⬆ Nv${game.teams[0].techLevel + 1} (₡${cost})`;
    upgBtn.classList.remove('hidden');
  } else {
    upgBtn.classList.add('hidden');
  }

  const isFactory = b.type === 'barracks' || b.type === 'light_factory' || b.type === 'heavy_factory';
  $('btn-bldg-rally').classList.toggle('hidden', !isFactory);
}

$('btn-bldg-rally').addEventListener('click', () => {
  if (!game) return;
  settingRally = true;
  game.notify('Toque no mapa para definir o Ponto de Encontro!');
});

$('btn-bldg-upgrade').addEventListener('click', () => {
  if (!game) return;
  game.upgradeConyard();
  renderBuildGrid();
});

$('btn-bldg-repair').addEventListener('click', () => {
  if (!game || !game.selectedBuilding) return;
  game.selectedBuilding.repairing = !game.selectedBuilding.repairing;
  game.notify(game.selectedBuilding.repairing ? 'Reparando estrutura...' : 'Reparo pausado.');
});

$('btn-bldg-sell').addEventListener('click', () => {
  if (!game || !game.selectedBuilding) return;
  if (game.selectedBuilding.type === 'conyard' && game.buildings.filter((b) => b.team === 0 && b.type === 'conyard').length === 1) {
    game.notify('Não é possível vender seu último Pátio!');
    return;
  }
  game.sellBuilding(game.selectedBuilding);
  renderBuildGrid();
});

function getSelectedUnits() {
  return game ? game.units.filter((u) => u.selected && u.hp > 0 && u.team === 0) : [];
}

function updateDockMode() {
  const sel = getSelectedUnits();
  if (sel.length > 0) {
    $('dock-build').classList.add('hidden');
    $('dock-units').classList.remove('hidden');
  } else {
    $('dock-units').classList.add('hidden');
    $('dock-build').classList.remove('hidden');
  }
}

function updateSelectedUnitsBar() {
  const sel = getSelectedUnits();
  if (sel.length === 0) {
    if ($('dock-build').classList.contains('hidden')) updateDockMode();
    return;
  }
  const title = sel.length === 1 ? UNITS[sel[0].type].name : `${sel.length} Unidades`;
  $('sel-unit-title').textContent = title;
  const avgHp = sel.reduce((acc, u) => acc + u.hp / u.maxHp, 0) / sel.length;
  $('sel-unit-hp-fill').style.width = `${Math.round(avgHp * 100)}%`;
  $('ord-harvest').classList.toggle('hidden', !sel.some((u) => u.isHarvester));
}

$('btn-deselect').addEventListener('click', () => {
  if (!game) return;
  game.units.forEach((u) => (u.selected = false));
  updateDockMode();
});

$('ord-stop').addEventListener('click', () => {
  getSelectedUnits().forEach((u) => {
    u.moveTarget = null;
    u.attackTarget = null;
    u.attackMove = false;
  });
  SFX.order();
});

$('ord-attack-move').addEventListener('click', () => {
  const sel = getSelectedUnits();
  const enemy = game.findNearestEnemy(sel[0].x, sel[0].y, 0, 99);
  if (enemy) {
    const tx = enemy.x !== undefined ? enemy.x : enemy.cx;
    const ty = enemy.y !== undefined ? enemy.y : enemy.cy;
    sel.forEach((u) => {
      u.moveTarget = { x: tx, y: ty };
      u.attackMove = true;
    });
    SFX.order();
    game.notify('Unidades avançando em patrulha de combate!');
  }
});

$('ord-harvest').addEventListener('click', () => {
  getSelectedUnits().forEach((u) => {
    if (u.isHarvester) {
      u.moveTarget = null;
      u.harvestState = 'seek';
    }
  });
  SFX.order();
});

$('ord-retreat').addEventListener('click', () => {
  const cy = game.buildings.find((b) => b.team === 0 && b.hp > 0);
  if (!cy) return;
  getSelectedUnits().forEach((u) => {
    u.attackTarget = null;
    u.attackMove = false;
    u.moveTarget = { x: cy.cx + (Math.random() - 0.5) * 3, y: cy.cy + 2.5 };
  });
  SFX.order();
});

$('ord-select-same').addEventListener('click', () => {
  const sel = getSelectedUnits();
  if (sel.length === 0) return;
  const types = new Set(sel.map((u) => u.type));
  game.units.forEach((u) => {
    if (u.team === 0 && u.hp > 0 && types.has(u.type)) u.selected = true;
  });
  SFX.select();
  updateDockMode();
});

// ===== CONTROLES FLUTUANTES =====
$('btn-box-mode').addEventListener('click', () => {
  if (!game) return;
  game.boxSelectMode = !game.boxSelectMode;
  $('btn-box-mode').classList.toggle('active', game.boxSelectMode);
});

$('btn-select-army').addEventListener('click', () => {
  if (!game) return;
  let count = 0;
  game.units.forEach((u) => {
    if (u.team === 0 && u.hp > 0 && !u.isHarvester) {
      u.selected = true;
      count++;
    } else {
      u.selected = false;
    }
  });
  if (count > 0) {
    SFX.select();
    updateDockMode();
  } else {
    game.notify('Nenhuma unidade de combate disponível.');
  }
});

$('btn-home-base').addEventListener('click', () => {
  if (!game) return;
  const cy = game.buildings.find((b) => b.team === 0 && b.hp > 0);
  if (cy) {
    game.cam.x = cy.cx * TILE_SIZE;
    game.cam.y = cy.cy * TILE_SIZE;
  }
});

$('btn-zoom-in').addEventListener('click', () => {
  if (game) game.cam.zoom = Math.min(1.8, game.cam.zoom + 0.2);
});
$('btn-zoom-out').addEventListener('click', () => {
  if (game) game.cam.zoom = Math.max(0.55, game.cam.zoom - 0.2);
});

// ===== CONTROLES TOUCH / POINTER NO CANVAS =====
const canvasEl = $('game-canvas');
const activePointers = new Map();
let panLast = null;
let dragStart = null;
let movedDist = 0;
let pinchStartDist = 0;
let pinchStartZoom = 1;
let longPressTimer = null;
let lastTapTime = 0;
let lastTappedUnitId = null;

function screenToWorld(sx, sy) {
  const rect = canvasEl.getBoundingClientRect();
  const cx = sx - rect.left;
  const cy = sy - rect.top;
  const wx = (cx - canvasEl.width / 2) / game.cam.zoom + game.cam.x;
  const wy = (cy - canvasEl.height / 2) / game.cam.zoom + game.cam.y;
  return { wx: wx / TILE_SIZE, wy: wy / TILE_SIZE, sx: cx, sy: cy };
}

canvasEl.addEventListener('pointerdown', (e) => {
  if (!game) return;
  SFX.unlock();
  canvasEl.setPointerCapture(e.pointerId);
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  clearTimeout(longPressTimer);

  if (activePointers.size === 1) {
    panLast = { x: e.clientX, y: e.clientY };
    dragStart = { x: e.clientX, y: e.clientY };
    movedDist = 0;

    const pt = screenToWorld(e.clientX, e.clientY);
    game.hoverTile = { tx: Math.floor(pt.wx), ty: Math.floor(pt.wy) };

    if (game.boxSelectMode) {
      game.dragBox = { x0: pt.sx, y0: pt.sy, x1: pt.sx, y1: pt.sy };
    } else {
      // Segurar 350ms sem arrastar ativa Seleção em Caixa automaticamente!
      longPressTimer = setTimeout(() => {
        if (movedDist < 10 && activePointers.size === 1 && !game.placingBuilding && !game.targetingSuper) {
          game.boxSelectMode = true;
          $('btn-box-mode').classList.add('active');
          game.dragBox = { x0: pt.sx, y0: pt.sy, x1: pt.sx, y1: pt.sy };
          SFX.haptic(18);
        }
      }, 350);
    }
  } else if (activePointers.size === 2) {
    const pts = Array.from(activePointers.values());
    pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    pinchStartZoom = game.cam.zoom;
    game.dragBox = null;
  }
});

canvasEl.addEventListener('pointermove', (e) => {
  if (!game || !activePointers.has(e.pointerId)) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size === 2) {
    clearTimeout(longPressTimer);
    const pts = Array.from(activePointers.values());
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (pinchStartDist > 10) {
      game.cam.zoom = Math.max(0.55, Math.min(1.85, pinchStartZoom * (d / pinchStartDist)));
    }
    return;
  }

  const pt = screenToWorld(e.clientX, e.clientY);
  game.hoverTile = { tx: Math.floor(pt.wx), ty: Math.floor(pt.wy) };

  if (game.boxSelectMode && game.dragBox) {
    game.dragBox.x1 = pt.sx;
    game.dragBox.y1 = pt.sy;
    movedDist += 5;
    return;
  }

  if (panLast) {
    const dx = e.clientX - panLast.x;
    const dy = e.clientY - panLast.y;
    movedDist += Math.hypot(dx, dy);
    if (movedDist > 8) {
      clearTimeout(longPressTimer);
      game.cam.x -= dx / game.cam.zoom;
      game.cam.y -= dy / game.cam.zoom;
      clampCamera();
    }
    panLast = { x: e.clientX, y: e.clientY };
  }
});

canvasEl.addEventListener('pointerup', (e) => {
  clearTimeout(longPressTimer);
  if (!game) return;
  activePointers.delete(e.pointerId);

  if (game.boxSelectMode && game.dragBox) {
    const box = game.dragBox;
    game.dragBox = null;
    const minX = Math.min(box.x0, box.x1);
    const maxX = Math.max(box.x0, box.x1);
    const minY = Math.min(box.y0, box.y1);
    const maxY = Math.max(box.y0, box.y1);
    if (maxX - minX > 12 || maxY - minY > 12) {
      const rect = canvasEl.getBoundingClientRect();
      const tl = screenToWorld(minX + rect.left, minY + rect.top);
      const br = screenToWorld(maxX + rect.left, maxY + rect.top);
      game.units.forEach((u) => {
        u.selected = u.team === 0 && u.hp > 0 && u.x >= tl.wx && u.x <= br.wx && u.y >= tl.wy && u.y <= br.wy;
      });
      SFX.select();
      game.boxSelectMode = false;
      $('btn-box-mode').classList.remove('active');
      updateDockMode();
      return;
    }
  }

  if (movedDist <= 12 && activePointers.size === 0) {
    handleTap(e.clientX, e.clientY);
  }
  panLast = null;
});

canvasEl.addEventListener('pointercancel', (e) => {
  clearTimeout(longPressTimer);
  activePointers.delete(e.pointerId);
  game && (game.dragBox = null);
});

// Mouse wheel zoom no desktop
canvasEl.addEventListener('wheel', (e) => {
  if (!game) return;
  e.preventDefault();
  const delta = e.deltaY < 0 ? 0.12 : -0.12;
  game.cam.zoom = Math.max(0.55, Math.min(1.85, game.cam.zoom + delta));
}, { passive: false });

function clampCamera() {
  const maxPx = game.map.size * TILE_SIZE;
  game.cam.x = Math.max(0, Math.min(maxPx, game.cam.x));
  game.cam.y = Math.max(0, Math.min(maxPx, game.cam.y));
}

function handleTap(clientX, clientY) {
  const { wx, wy } = screenToWorld(clientX, clientY);
  const tx = Math.floor(wx);
  const ty = Math.floor(wy);

  // 0. Ponto de Encontro (Rally Point)
  if (settingRally) {
    settingRally = false;
    game.rallyPoint = { x: Math.max(1, Math.min(game.map.size - 1, wx)), y: Math.max(1, Math.min(game.map.size - 1, wy)) };
    SFX.order();
    game.notify('Ponto de Encontro definido!');
    return;
  }

  // 1. Lançar Superarma
  if (game.targetingSuper) {
    game.fireSuperweapon(wx, wy);
    $('super-banner').classList.add('hidden');
    return;
  }

  // 2. Posicionar Edifício
  if (game.placingBuilding) {
    const id = game.placingBuilding;
    const def = BUILDINGS[id];
    if (game.map.canPlaceBuilding(tx, ty, def.w, def.h, 0, game.buildings)) {
      game.placeBuilding(id, tx, ty, 0);
      game.buildQueue = null;
      game.placingBuilding = null;
      $('place-banner').classList.add('hidden');
      renderBuildGrid();
    } else {
      game.notify('Posição inválida! Coloque sobre ROCHA perto da base.');
    }
    return;
  }

  // 3. Verifica toque em unidade aliada (duplo-toque seleciona todas iguais!)
  const tappedAlly = game.units.find(
    (u) => u.team === 0 && u.hp > 0 && Math.hypot(u.x - wx, u.y - wy) <= 0.75
  );
  if (tappedAlly) {
    const now = performance.now();
    const isDouble = lastTappedUnitId === tappedAlly.id && now - lastTapTime < 380;
    lastTapTime = now;
    lastTappedUnitId = tappedAlly.id;

    if (isDouble) {
      game.units.forEach((u) => {
        u.selected = u.team === 0 && u.hp > 0 && u.type === tappedAlly.type;
      });
      game.notify(`Todas as unidades ${UNITS[tappedAlly.type].name} selecionadas!`);
    } else {
      game.units.forEach((u) => (u.selected = u === tappedAlly));
    }
    game.selectedBuilding = null;
    SFX.select();
    updateDockMode();
    return;
  }

  // 4. Se há unidades selecionadas -> ordem de Ataque ou Movimento
  const sel = getSelectedUnits();
  if (sel.length > 0) {
    const tappedEnemyU = game.units.find(
      (u) => u.team !== 0 && u.hp > 0 && Math.hypot(u.x - wx, u.y - wy) <= 0.85
    );
    const tappedEnemyB = game.buildings.find(
      (b) => b.team !== 0 && b.hp > 0 && wx >= b.tx && wx <= b.tx + b.w && wy >= b.ty && wy <= b.ty + b.h
    );
    const target = tappedEnemyU || tappedEnemyB;

    if (target) {
      sel.forEach((u) => {
        u.attackTarget = target;
        u.moveTarget = null;
      });
      game.spawnOrderMarker(
        target.x !== undefined ? target.x : target.cx,
        target.y !== undefined ? target.y : target.cy,
        '#ff4d42'
      );
      SFX.order();
      return;
    }

    // Mover em formação
    const cols = Math.ceil(Math.sqrt(sel.length));
    sel.forEach((u, idx) => {
      const ox = ((idx % cols) - (cols - 1) / 2) * 0.9;
      const oy = (Math.floor(idx / cols) - (cols - 1) / 2) * 0.9;
      u.attackTarget = null;
      u.attackMove = false;
      if (u.isHarvester) {
        u.harvestState = 'manual';
      }
      u.moveTarget = {
        x: Math.max(1, Math.min(game.map.size - 1, wx + ox)),
        y: Math.max(1, Math.min(game.map.size - 1, wy + oy)),
      };
    });
    game.spawnOrderMarker(wx, wy, '#52ff98');
    SFX.order();
    return;
  }

  // 5. Selecionar edifício aliado
  const tappedB = game.buildings.find(
    (b) => b.team === 0 && b.hp > 0 && wx >= b.tx && wx <= b.tx + b.w && wy >= b.ty && wy <= b.ty + b.h
  );
  if (tappedB) {
    game.selectedBuilding = tappedB;
    SFX.select();
    updateSelectedBuildingBar();
  } else {
    game.selectedBuilding = null;
  }
}

// Toque e arrasto no minimapa para pular câmera
const miniEl = $('minimap-canvas');
let miniDragging = false;
function panMinimap(e) {
  if (!game || !game.hasRadarPowered(0)) return;
  const rect = miniEl.getBoundingClientRect();
  const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
  game.cam.x = rx * game.map.size * TILE_SIZE;
  game.cam.y = ry * game.map.size * TILE_SIZE;
  clampCamera();
}
miniEl.addEventListener('pointerdown', (e) => {
  miniDragging = true;
  miniEl.setPointerCapture(e.pointerId);
  panMinimap(e);
});
miniEl.addEventListener('pointermove', (e) => {
  if (miniDragging) panMinimap(e);
});
miniEl.addEventListener('pointerup', () => (miniDragging = false));
miniEl.addEventListener('pointercancel', () => (miniDragging = false));

// ===== VELOCIDADE, ÁUDIO, PAUSA E FIM DE JOGO =====
$('btn-speed').addEventListener('click', () => {
  if (!game) return;
  const speeds = [1, 1.5, 2];
  const idx = (speeds.indexOf(game.gameSpeed) + 1) % speeds.length;
  game.gameSpeed = speeds[idx];
  $('btn-speed').textContent = `${game.gameSpeed}×`;
  SFX.select();
});

$('btn-audio').addEventListener('click', () => {
  SFX.unlock();
  const m = SFX.toggleMute();
  $('btn-audio').textContent = m ? '🔇' : '🔊';
});

$('btn-pause').addEventListener('click', () => {
  if (!game) return;
  game.paused = true;
  $('modal-pause').classList.remove('hidden');
});

$('btn-resume').addEventListener('click', () => {
  if (!game) return;
  game.paused = false;
  $('modal-pause').classList.add('hidden');
});

$('btn-restart').addEventListener('click', () => {
  startGame();
});

$('btn-quit').addEventListener('click', () => {
  game = null;
  $('modal-pause').classList.add('hidden');
  renderCareerStats();
  showScreen('screen-title');
});

function loadCareer() {
  try {
    return JSON.parse(localStorage.getItem('duna2_career') || '{"wins":0,"games":0,"bestSpice":0}');
  } catch {
    return { wins: 0, games: 0, bestSpice: 0 };
  }
}

function saveCareer(victory, spice) {
  const c = loadCareer();
  c.games++;
  if (victory) c.wins++;
  c.bestSpice = Math.max(c.bestSpice, Math.floor(spice));
  try { localStorage.setItem('duna2_career', JSON.stringify(c)); } catch {}
}

function renderCareerStats() {
  const c = loadCareer();
  const el = $('career-stats');
  if (!el) return;
  if (c.games > 0) {
    el.classList.remove('hidden');
    el.innerHTML = `<span>🏆 Vitórias: <strong>${c.wins}/${c.games}</strong></span><span>🟠 Recorde Melange: <strong>₡ ${c.bestSpice}</strong></span>`;
  }
}

function showEndModal(victory) {
  const t0 = game.teams[0];
  saveCareer(victory, t0.spiceCollected);
  $('end-portrait').src = t0.house.portrait;
  $('end-title').textContent = victory ? 'VITÓRIA EM ARRAKIS!' : 'BASE DESTRUÍDA';
  $('end-subtitle').textContent = victory
    ? `A ${t0.house.name} domina a Especiaria!`
    : 'Suas forças foram derrotadas no deserto.';
  const mins = Math.floor(game.elapsed / 60);
  const secs = Math.floor(game.elapsed % 60);
  $('end-stats').innerHTML =
    `Tempo: ${mins}m ${secs}s<br>` +
    `Especiaria Colhida: ₡ ${Math.floor(t0.spiceCollected)}<br>` +
    `Inimigos Destruídos: ${t0.kills}`;
  $('modal-end').classList.remove('hidden');
}

$('btn-play-again').addEventListener('click', () => startGame());
$('btn-end-menu').addEventListener('click', () => {
  game = null;
  $('modal-end').classList.add('hidden');
  renderCareerStats();
  showScreen('screen-title');
});

// Carrega texturas e histórico ao abrir
Assets.load();
renderCareerStats();
