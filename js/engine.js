// Motor principal RTS 2026: terreno fotorrealista orgânico, névoa suave, Carryalls, iluminação e VFX cinematográficos

class GameEngine {
  constructor(playerHouseId, difficulty, mapSize, callbacks) {
    this.callbacks = callbacks;
    this.map = new GameMap(mapSize);
    this.difficulty = difficulty;
    this.paused = false;
    this.ended = false;
    this.elapsed = 0;

    const rivals = Object.keys(HOUSES).filter((k) => k !== playerHouseId);
    const enemyHouseId = rivals[Math.floor(Math.random() * rivals.length)];
    const dCfg = DIFFICULTIES[difficulty] || DIFFICULTIES.commander;
    this.diffCfg = dCfg;

    this.teams = [
      {
        house: HOUSES[playerHouseId],
        credits: dCfg.playerCredits,
        storage: 3000,
        powerProd: 20,
        powerUse: 0,
        power: 20,
        techLevel: 1,
        spiceCollected: 0,
        kills: 0,
        superCd: 0,
      },
      {
        house: HOUSES[enemyHouseId],
        credits: dCfg.aiCredits,
        storage: 4000,
        powerProd: 20,
        powerUse: 0,
        power: 20,
        techLevel: 3,
        spiceCollected: 0,
        kills: 0,
        superCd: 0,
      },
    ];

    this.buildings = [];
    this.units = [];
    this.carryalls = [];
    this.projectiles = [];
    this.particles = [];
    this.decals = [];
    this.floatingTexts = [];
    this.minimapPings = [];
    this.orderMarkers = [];
    this.lastAttackPos = null;
    this.worm = new Sandworm(mapSize);

    // Offscreen caches para terreno orgânico e névoa suave 2026
    this.terrainCanvas = document.createElement('canvas');
    this.terrainCanvas.width = mapSize * TILE_SIZE;
    this.terrainCanvas.height = mapSize * TILE_SIZE;
    this.terrainBakedWithAssets = false;

    this.fogCanvas = document.createElement('canvas');
    this.fogCanvas.width = mapSize;
    this.fogCanvas.height = mapSize;
    this.fogImgData = this.fogCanvas.getContext('2d').createImageData(mapSize, mapSize);

    // Filas de produção
    this.buildQueue = null;
    this.unitQueues = [];
    this.rallyPoint = null;

    // Clima, câmera e velocidade
    this.gameSpeed = 1;
    this.shake = 0;
    this.sandstorm = { active: false, timer: 55 };
    this.windWisps = Array.from({ length: 28 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 45 + Math.random() * 85,
      spd: 0.2 + Math.random() * 0.28,
    }));

    // Seleção e modos
    this.selectedBuilding = null;
    this.placingBuilding = null;
    this.targetingSuper = false;
    this.boxSelectMode = false;
    this.dragBox = null;

    this.cam = { x: 0, y: 0, zoom: 1.0 };

    this.setupInitialBases();
    this.ai = new EnemyAI(1, this.teams[1].house, difficulty);
    this.recalcPowerAndStorage();
    this.updateFog();
  }

  setupInitialBases() {
    const N = this.map.size;
    const px = 7;
    const py = N - 11;
    this.map.paintRect(px - 2, py - 2, 9, 9, TERRAIN.CONCRETE);
    this.placeBuilding('conyard', px, py, 0, true);

    if (this.diffCfg.playerStarterBase === 'full') {
      this.placeBuilding('windtrap', px - 2, py, 0, true);
      this.placeBuilding('refinery', px, py + 3, 0, true);
      this.spawnUnit('tank', px + 4.2, py + 1.2, 0);
      this.spawnUnit('trike', px + 4.5, py + 2.6, 0);
      this.spawnUnit('infantry', px + 3.8, py + 4.2, 0);
    } else if (this.diffCfg.playerStarterBase === 'mid') {
      this.placeBuilding('windtrap', px - 2, py, 0, true);
      this.spawnUnit('tank', px + 4.2, py + 1.5, 0);
      this.spawnUnit('trike', px + 4.5, py + 2.8, 0);
      this.spawnUnit('infantry', px + 3.5, py + 4.0, 0);
    } else {
      this.spawnUnit('trike', px + 4.5, py + 1.5, 0);
      this.spawnUnit('infantry', px + 4.5, py + 3.2, 0);
      this.spawnUnit('infantry', px + 3.5, py + 4.2, 0);
    }

    const ex = N - 11;
    const ey = 7;
    this.map.paintRect(ex - 1, ey - 1, 7, 7, TERRAIN.CONCRETE);
    this.placeBuilding('conyard', ex, ey, 1, true);
    this.placeBuilding('windtrap', ex - 3, ey, 1, true);
    this.placeBuilding('refinery', ex, ey + 4, 1, true);
    if (this.diffCfg.aiStarterTank) {
      this.spawnUnit('tank', ex - 2, ey + 4, 1);
    }

    this.cam.x = (px + 1.5) * TILE_SIZE;
    this.cam.y = (py + 1.5) * TILE_SIZE;
    this.map.dirty = true;
  }

  placeBuilding(type, tx, ty, team, free = false) {
    const def = BUILDINGS[type];
    const house = this.teams[team].house;

    if (def.isFloor) {
      for (let dy = 0; dy < def.h; dy++) {
        for (let dx = 0; dx < def.w; dx++) {
          this.map.setTile(tx + dx, ty + dy, TERRAIN.CONCRETE);
        }
      }
      if (team === 0) SFX.place();
      return null;
    }

    const cov = this.map.concreteCoverage(tx, ty, def.w, def.h);
    // Concreto pré-construído dá bônus de blindagem (+15%); caso contrário aplica fundação automática sem punição
    const b = new Building(type, tx, ty, team, house, 1.0);
    if (!free && cov >= 0.75) {
      b.maxHp = Math.round(b.maxHp * 1.15);
      b.hp = b.maxHp;
    }
    for (let dy = 0; dy < def.h; dy++) {
      for (let dx = 0; dx < def.w; dx++) {
        this.map.setTile(tx + dx, ty + dy, TERRAIN.CONCRETE);
      }
    }
    this.buildings.push(b);

    // Refinaria entrega 1 Colheitadeira + 1 Ornitóptero Carryall para retorno ultrarrápido!
    if (type === 'refinery') {
      const h = this.spawnUnit('harvester', b.cx, b.cy + 1.6, team);
      h.pickFreshRandomSpice(this);
      this.carryalls.push(new Carryall(b.cx, b.cy - 0.5, team, house));
    }

    if (team === 0) {
      SFX.place();
      this.recalcPowerAndStorage();
      if (type === 'palace') {
        this.teams[0].superCd = 15;
        this.notify('Palácio erguido! Superarma carregando...');
      }
    } else {
      this.recalcPowerAndStorage();
    }
    return b;
  }

  spawnUnit(type, x, y, team) {
    const u = new Unit(type, x, y, team, this.teams[team].house);
    if (u.isHarvester) u.pickFreshRandomSpice(this);
    this.units.push(u);
    return u;
  }

  spawnUnitFromFactory(type, team) {
    const def = UNITS[type];
    const prod = this.buildings.find((b) => b.team === team && b.hp > 0 && b.type === def.producer);
    if (!prod) return null;
    const angle = Math.random() * Math.PI * 2;
    const sx = Math.max(1, Math.min(this.map.size - 1, prod.cx + Math.cos(angle) * 2.2));
    const sy = Math.max(1, Math.min(this.map.size - 1, prod.cy + Math.sin(angle) * 2.2));
    const u = this.spawnUnit(type, sx, sy, team);
    if (team === 0 && this.rallyPoint && !u.isHarvester) {
      u.moveTarget = { x: this.rallyPoint.x, y: this.rallyPoint.y };
      u.attackMove = true;
    }
    return u;
  }

  spawnOrderMarker(wx, wy, color = '#4eff95') {
    this.orderMarkers.push({ x: wx, y: wy, color, life: 0.65, maxLife: 0.65 });
  }

  recalcPowerAndStorage() {
    const stormBoost = this.sandstorm?.active ? 1.4 : 1.0;
    for (let t = 0; t < 2; t++) {
      let prod = 0;
      let use = 0;
      let storage = 2000;
      for (const b of this.buildings) {
        if (b.team !== t || b.hp <= 0) continue;
        const def = BUILDINGS[b.type];
        if (def.power > 0) {
          prod += b.type === 'windtrap' ? Math.round(def.power * stormBoost) : def.power;
        }
        if (def.power < 0) use += Math.abs(def.power);
        if (def.storage) storage += def.storage;
      }
      this.teams[t].powerProd = prod;
      this.teams[t].powerUse = use;
      this.teams[t].power = prod - use;
      this.teams[t].storage = storage;
      if (this.teams[t].credits > storage) {
        this.teams[t].credits = storage;
      }
    }
  }

  hasRadarPowered(team = 0) {
    return (
      this.teams[team].power >= 0 &&
      this.buildings.some((b) => b.team === team && b.hp > 0 && b.type === 'radar')
    );
  }

  canBuildBuilding(id) {
    const def = BUILDINGS[id];
    const t0 = this.teams[0];
    if (def.tech > t0.techLevel) return { ok: false, reason: `Requer Pátio Nv ${def.tech}` };
    if (def.req) {
      for (const r of def.req) {
        if (!this.buildings.some((b) => b.team === 0 && b.hp > 0 && b.type === r)) {
          return { ok: false, reason: `Requer ${BUILDINGS[r].name}` };
        }
      }
    }
    return { ok: true };
  }

  canBuildUnit(id) {
    const def = UNITS[id];
    const t0 = this.teams[0];
    if (def.houseOnly && def.houseOnly !== t0.house.id) return { hidden: true, ok: false };
    if (def.tech > t0.techLevel) return { ok: false, reason: `Requer Pátio Nv ${def.tech}` };
    if (!this.buildings.some((b) => b.team === 0 && b.hp > 0 && b.type === def.producer)) {
      return { ok: false, reason: `Requer ${BUILDINGS[def.producer].name}` };
    }
    return { ok: true };
  }

  startBuildBuilding(id) {
    if (this.buildQueue || this.placingBuilding) return;
    const def = BUILDINGS[id];
    const t0 = this.teams[0];
    const check = this.canBuildBuilding(id);
    if (!check.ok) {
      this.notify(check.reason);
      return;
    }
    if (t0.credits < def.cost) {
      this.notify('Créditos insuficientes!');
      return;
    }
    t0.credits -= def.cost;
    this.buildQueue = { id, progress: 0, total: def.buildTime, ready: false };
    SFX.select();
  }

  startBuildUnit(id) {
    if (this.unitQueues.length >= 5) {
      this.notify('Fila de produção cheia (máx 5)!');
      return;
    }
    const def = UNITS[id];
    const t0 = this.teams[0];
    const check = this.canBuildUnit(id);
    if (!check.ok) {
      if (check.reason) this.notify(check.reason);
      return;
    }
    const cost = Math.round(def.cost * t0.house.bonuses.cost);
    if (t0.credits < cost) {
      this.notify('Créditos insuficientes!');
      return;
    }
    t0.credits -= cost;
    this.unitQueues.push({ id, progress: 0, total: def.buildTime });
    SFX.select();
  }

  upgradeConyard() {
    const cy = this.buildings.find((b) => b.team === 0 && b.hp > 0 && b.type === 'conyard');
    if (!cy) return;
    const t0 = this.teams[0];
    if (t0.techLevel >= 3) return;
    const cost = t0.techLevel === 1 ? 450 : 750;
    if (t0.credits < cost) {
      this.notify(`Precisa de ₡ ${cost} para evoluir!`);
      return;
    }
    t0.credits -= cost;
    t0.techLevel++;
    cy.level = t0.techLevel;
    SFX.buildDone();
    this.notify(`Pátio evoluído para Nível ${t0.techLevel}!`);
  }

  sellBuilding(b) {
    if (!b || b.team !== 0) return;
    const def = BUILDINGS[b.type];
    const refund = Math.round((def.cost || 400) * 0.5 * (b.hp / b.maxHp));
    this.teams[0].credits = Math.min(this.teams[0].storage, this.teams[0].credits + refund);
    b.hp = 0;
    this.selectedBuilding = null;
    this.recalcPowerAndStorage();
    SFX.place();
    this.notify(`Edifício vendido (+₡ ${refund})`);
  }

  fireSuperweapon(wx, wy) {
    const t0 = this.teams[0];
    if (t0.superCd > 0) return;
    const sw = t0.house.superweapon;
    t0.superCd = sw.cooldown;
    this.targetingSuper = false;

    if (sw.id === 'fremen') {
      for (let i = 0; i < 3; i++) {
        const u = this.spawnUnit('fremen_unit', wx + (i - 1) * 0.8, wy + (Math.random() - 0.5), 0);
        u.attackMove = true;
      }
      SFX.buildDone();
      this.notify('Guerreiros Fremen chegaram!');
    } else if (sw.id === 'death_hand') {
      SFX.explode(true);
      this.shake = 18;
      this.spawnExplosion(wx, wy, 4.2);
      this.spawnDecal(wx, wy, 'crater', 0);
      this.applyDamage(wx, wy, 680, 4.4, 0, null, false);
      this.notify('Míssil Mão da Morte detonado!');
    } else if (sw.id === 'saboteur') {
      const u = this.spawnUnit('saboteur_unit', wx, wy, 0);
      const enemyB = this.findNearestEnemy(wx, wy, 0, 20);
      if (enemyB) u.attackTarget = enemyB;
      SFX.order();
      this.notify('Sabotador Ordos infiltrado!');
    }
  }

  findNearestEnemy(x, y, myTeam, maxRange) {
    let best = null;
    let bestD = maxRange;
    for (const u of this.units) {
      if (u.hp <= 0 || u.team === myTeam || u.airlifted) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d < bestD) {
        bestD = d;
        best = u;
      }
    }
    if (!best) {
      for (const b of this.buildings) {
        if (b.hp <= 0 || b.team === myTeam) continue;
        const d = Math.hypot(b.cx - x, b.cy - y) - 0.6;
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
    }
    if (!best && this.worm && this.worm.state !== 'retreat') {
      const d = Math.hypot(this.worm.x - x, this.worm.y - y);
      if (d < bestD) best = this.worm;
    }
    return best;
  }

  findNearestBuilding(x, y, team, type) {
    let best = null;
    let bestD = Infinity;
    for (const b of this.buildings) {
      if (b.hp <= 0 || b.team !== team || b.type !== type) continue;
      const d = Math.hypot(b.cx - x, b.cy - y);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  spawnDecal(x, y, kind, angle = 0) {
    if (this.decals.length > 180) this.decals.shift();
    this.decals.push({
      x,
      y,
      kind,
      angle,
      life: kind === 'crater' ? 28 : 6.0,
      maxLife: kind === 'crater' ? 28 : 6.0,
    });
  }

  spawnFloatingText(x, y, text, color = '#ffe066') {
    this.floatingTexts.push({ x, y, text, color, life: 1.45, maxLife: 1.45 });
  }

  spawnProjectile(x, y, target, damage, kind, team, splash = 0, converts = false, attackerUnit = null) {
    this.projectiles.push(new Projectile(x, y, target, damage, kind, team, splash, converts, attackerUnit));
  }

  applyDamage(tx, ty, damage, splash, attackerTeam, directTarget, converts = false, attackerUnit = null) {
    if (converts && directTarget && directTarget.isHarvester === false && directTarget.speed !== undefined) {
      directTarget.team = attackerTeam;
      directTarget.convertedTimer = 14;
      directTarget.attackTarget = null;
      this.spawnFloatingText(directTarget.x, directTarget.y - 0.5, 'CONVERTIDO!', '#72ff6b');
    }

    if (splash > 0) {
      for (const u of this.units) {
        if (u.hp <= 0 || u.airlifted) continue;
        const d = Math.hypot(u.x - tx, u.y - ty);
        if (d <= splash) {
          const factor = 1 - (d / splash) * 0.6;
          this.damageEntity(u, damage * factor, attackerTeam, attackerUnit);
        }
      }
      for (const b of this.buildings) {
        if (b.hp <= 0) continue;
        const d = Math.hypot(b.cx - tx, b.cy - ty);
        if (d <= splash + 0.7) {
          this.damageEntity(b, damage * 0.75, attackerTeam, attackerUnit);
        }
      }
    } else if (directTarget && directTarget.hp > 0) {
      this.damageEntity(directTarget, damage, attackerTeam, attackerUnit);
    }
  }

  damageEntity(ent, amount, attackerTeam, attackerUnit = null) {
    const wasAlive = ent.hp > 0;
    ent.hp -= amount;
    if (ent.team === 0 && wasAlive && amount > 15) {
      const ex = ent.x !== undefined ? ent.x : ent.cx;
      const ey = ent.y !== undefined ? ent.y : ent.cy;
      this.minimapPings.push({ x: ex, y: ey, life: 2.2 });
      this.lastAttackPos = { x: ex, y: ey };
      this.notifyThrottled('Base ou unidade sob ataque! Toque aqui para ver.');
    }
    if (wasAlive && ent.hp <= 0) {
      if (ent === this.worm) return;
      const ex = ent.x !== undefined ? ent.x : ent.cx;
      const ey = ent.y !== undefined ? ent.y : ent.cy;
      this.spawnExplosion(ex, ey, ent.w ? 2.6 : 1.15);
      this.spawnDecal(ex, ey, 'crater', 0);
      if (this.isVisibleToPlayer(ex, ey)) {
        SFX.explode(!!ent.w);
        this.shake = Math.max(this.shake, ent.w ? 12 : 5);
      }
      if (attackerTeam >= 0 && this.teams[attackerTeam]) {
        this.teams[attackerTeam].kills++;
      }
      if (attackerUnit && attackerUnit.hp > 0 && attackerUnit.addKill) {
        attackerUnit.addKill(this);
      }
      if (ent.type && UNITS[ent.type]?.selfDestruct) {
        this.applyDamage(ex, ey, 160, 2.5, ent.team, null, false, null);
      }
      if (ent.w) this.recalcPowerAndStorage();
    }
  }

  spawnExplosion(x, y, scale = 1) {
    // Onda de choque luminosa
    this.particles.push(new Particle(x, y, '#ffca66', 0.4, 20 * scale, true, false, true));
    // Núcleo incandescente
    this.particles.push(new Particle(x, y, '#fff7cc', 0.22, 12 * scale, false, false, true));
    // Chamas e fagulhas
    const fireCount = Math.round(10 * scale);
    for (let i = 0; i < fireCount; i++) {
      const colors = ['#ffe885', '#ff9426', '#e04224'];
      this.particles.push(
        new Particle(
          x + (Math.random() - 0.5) * 0.65 * scale,
          y + (Math.random() - 0.5) * 0.65 * scale,
          colors[i % colors.length],
          0.35 + Math.random() * 0.35,
          (4.5 + Math.random() * 5) * scale,
          false,
          false,
          true
        )
      );
    }
    // Nuvens de fumaça escura densa
    const smokeCount = Math.round(6 * scale);
    for (let i = 0; i < smokeCount; i++) {
      this.particles.push(
        new Particle(
          x + (Math.random() - 0.5) * 0.7 * scale,
          y + (Math.random() - 0.5) * 0.7 * scale,
          'rgba(32, 26, 22, 0.72)',
          0.9 + Math.random() * 0.7,
          (6 + Math.random() * 5) * scale,
          false,
          true,
          false
        )
      );
    }
  }

  isVisibleToPlayer(wx, wy) {
    const tx = Math.floor(wx);
    const ty = Math.floor(wy);
    if (!this.map.inBounds(tx, ty)) return false;
    return this.map.fog[this.map.idx(tx, ty)] === 2;
  }

  updateFog() {
    this.map.decayFog();
    for (const b of this.buildings) {
      if (b.team === 0 && b.hp > 0) {
        this.map.reveal(b.cx, b.cy, BUILDINGS[b.type].sight);
      }
    }
    for (const u of this.units) {
      if (u.team === 0 && u.hp > 0) {
        this.map.reveal(u.x, u.y, u.sight);
      }
    }
    for (const c of this.carryalls) {
      if (c.team === 0) this.map.reveal(c.x, c.y, 5);
    }

    // Atualiza textura suave da névoa de guerra
    const data = this.fogImgData.data;
    const fog = this.map.fog;
    for (let i = 0; i < fog.length; i++) {
      const f = fog[i];
      const o = i * 4;
      data[o] = 10;
      data[o + 1] = 7;
      data[o + 2] = 4;
      data[o + 3] = f === 0 ? 245 : f === 1 ? 128 : 0;
    }
    this.fogCanvas.getContext('2d').putImageData(this.fogImgData, 0, 0);
  }

  notify(msg, urgent = false) {
    if (this.callbacks?.onToast) this.callbacks.onToast(msg, urgent);
  }

  notifyThrottled(msg) {
    const now = performance.now();
    if (!this._lastAtkToast || now - this._lastAtkToast > 9000) {
      this._lastAtkToast = now;
      this.notify(msg, true);
      SFX.alert();
    }
  }

  update(rawDt) {
    if (this.paused || this.ended) return;
    const dt = rawDt * this.gameSpeed;
    this.elapsed += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - rawDt * 24);

    // Clima: Tempestade de Areia (+40% Energia Eólica + som de vento intenso)
    this.sandstorm.timer -= dt;
    if (this.sandstorm.timer <= 0) {
      this.sandstorm.active = !this.sandstorm.active;
      this.sandstorm.timer = this.sandstorm.active ? 16 : 65;
      this.recalcPowerAndStorage();
      SFX.setSandstorm(this.sandstorm.active);
      this.notify(
        this.sandstorm.active
          ? '🌪 Tempestade de Areia! Usinas Eólicas +40% Energia!'
          : '☀ Tempestade de Areia dissipada.'
      );
    }

    const windSpeed = this.sandstorm.active ? 3.2 : 1.0;
    for (const w of this.windWisps) {
      w.x += w.spd * windSpeed * rawDt;
      w.y += w.spd * 0.25 * windSpeed * rawDt;
      if (w.x > 1.2) { w.x = -0.2; w.y = Math.random(); }
      if (w.y > 1.15) w.y = -0.05;
    }

    const pwrMult = this.teams[0].power >= 0 ? 1.0 : 0.45;
    if (this.buildQueue && !this.buildQueue.ready) {
      this.buildQueue.progress += dt * pwrMult;
      if (this.buildQueue.progress >= this.buildQueue.total) {
        this.buildQueue.ready = true;
        SFX.buildDone();
        this.notify(`${BUILDINGS[this.buildQueue.id].name} pronto! Toque para posicionar.`);
        if (this.callbacks?.onBuildReady) this.callbacks.onBuildReady(this.buildQueue.id);
      }
    }

    if (this.unitQueues.length > 0) {
      const cur = this.unitQueues[0];
      cur.progress += dt * pwrMult;
      if (cur.progress >= cur.total) {
        this.unitQueues.shift();
        this.spawnUnitFromFactory(cur.id, 0);
        SFX.buildDone();
        this.notify(`${UNITS[cur.id].name} implantado!`);
      }
    }

    if (this.teams[0].superCd > 0) {
      this.teams[0].superCd = Math.max(0, this.teams[0].superCd - dt);
    }

    for (const b of this.buildings) b.update(dt, this);
    for (const u of this.units) u.update(dt, this);
    for (const c of this.carryalls) c.update(dt, this);
    for (const p of this.projectiles) p.update(dt, this);
    for (const pt of this.particles) pt.update(dt);
    for (const d of this.decals) d.life -= dt;
    for (const ft of this.floatingTexts) { ft.life -= dt; ft.y -= 0.7 * dt; }
    for (const pg of this.minimapPings) pg.life -= rawDt;
    for (const om of this.orderMarkers) om.life -= rawDt;
    this.worm.update(dt, this);
    this.ai.update(dt, this);

    this.buildings = this.buildings.filter((b) => b.hp > 0);
    this.units = this.units.filter((u) => u.hp > 0);
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.particles = this.particles.filter((pt) => pt.life > 0);
    this.decals = this.decals.filter((d) => d.life > 0);
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);
    this.minimapPings = this.minimapPings.filter((pg) => pg.life > 0);
    this.orderMarkers = this.orderMarkers.filter((om) => om.life > 0);

    this._fogTick = (this._fogTick || 0) + rawDt;
    if (this._fogTick >= 0.25) {
      this._fogTick = 0;
      this.updateFog();
      this.checkWinLoss();
    }
  }

  checkWinLoss() {
    const pAlive = this.buildings.some((b) => b.team === 0) || this.units.some((u) => u.team === 0);
    const eAlive = this.buildings.some((b) => b.team === 1) || this.units.some((u) => u.team === 1);
    if (!eAlive) {
      this.ended = true;
      if (this.callbacks?.onEnd) this.callbacks.onEnd(true);
    } else if (!pAlive) {
      this.ended = true;
      if (this.callbacks?.onEnd) this.callbacks.onEnd(false);
    }
  }

  // ===== PRÉ-RENDER ORGÂNICO DO TERRENO FOTORREALISTA (ZERO QUADRADOS DOS!) =====
  bakeTerrain() {
    const ctx = this.terrainCanvas.getContext('2d');
    Assets.ensurePatterns(ctx);
    const N = this.map.size;
    const ts = TILE_SIZE;
    const full = N * ts;

    // 1. Areia fotorrealista contínua
    ctx.fillStyle = Assets.sandPattern || '#c89b56';
    ctx.fillRect(0, 0, full, full);

    // 2. Dunas suaves com luz e sombra natural
    for (let ty = 0; ty < N; ty++) {
      for (let tx = 0; tx < N; tx++) {
        if (this.map.tiles[this.map.idx(tx, ty)] !== TERRAIN.DUNE) continue;
        const cx = (tx + 0.5) * ts;
        const cy = (ty + 0.5) * ts;
        const dg = ctx.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, ts * 0.9);
        dg.addColorStop(0, 'rgba(255, 215, 145, 0.28)');
        dg.addColorStop(0.55, 'rgba(155, 96, 36, 0.22)');
        dg.addColorStop(1, 'rgba(155, 96, 36, 0)');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(cx, cy, ts * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Campos de Especiaria orgânicos fotorrealistas (textura spice_tex com bordas arredondadas)
    ctx.save();
    ctx.beginPath();
    for (let ty = 0; ty < N; ty++) {
      for (let tx = 0; tx < N; tx++) {
        const t = this.map.tiles[this.map.idx(tx, ty)];
        if (t === TERRAIN.SPICE_LIGHT || t === TERRAIN.SPICE_THICK) {
          const r = t === TERRAIN.SPICE_THICK ? ts * 0.72 : ts * 0.56;
          ctx.moveTo((tx + 0.5) * ts + r, (ty + 0.5) * ts);
          ctx.arc((tx + 0.5) * ts, (ty + 0.5) * ts, r, 0, Math.PI * 2);
        }
      }
    }
    ctx.clip();
    if (Assets.spicePattern) {
      ctx.fillStyle = Assets.spicePattern;
      ctx.fillRect(0, 0, full, full);
    }
    // Realce âmbar sutil nas veias densas
    ctx.fillStyle = 'rgba(215, 86, 14, 0.22)';
    ctx.fillRect(0, 0, full, full);
    ctx.restore();

    // 4. Platôs de Rocha Basáltica orgânicos com sombra de relevo
    ctx.save();
    ctx.beginPath();
    for (let ty = 0; ty < N; ty++) {
      for (let tx = 0; tx < N; tx++) {
        const t = this.map.tiles[this.map.idx(tx, ty)];
        if (t === TERRAIN.ROCK || t === TERRAIN.CONCRETE) {
          const r = ts * 0.66;
          ctx.moveTo((tx + 0.5) * ts + r, (ty + 0.5) * ts);
          ctx.arc((tx + 0.5) * ts, (ty + 0.5) * ts, r, 0, Math.PI * 2);
        }
      }
    }
    // Sombra de borda do platô sobre a areia
    ctx.shadowColor = 'rgba(18, 11, 5, 0.75)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = Assets.rockPattern || '#443a32';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(220, 185, 130, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // 5. Lajes de Concreto fotorrealistas
    for (let ty = 0; ty < N; ty++) {
      for (let tx = 0; tx < N; tx++) {
        if (this.map.tiles[this.map.idx(tx, ty)] === TERRAIN.CONCRETE) {
          drawBuildingSprite(ctx, 'concrete', tx * ts, ty * ts, ts, ts, '#555', '#333');
        }
      }
    }

    this.map.dirty = false;
    this.terrainBakedWithAssets = Assets.loaded;
  }

  // ===== RENDERIZAÇÃO 60 FPS =====
  render(canvas, minimapCanvas) {
    const ctx = canvas.getContext('2d');
    Assets.ensurePatterns(ctx);

    if (this.map.dirty || (Assets.loaded && !this.terrainBakedWithAssets)) {
      this.bakeTerrain();
    }

    const w = canvas.width;
    const h = canvas.height;
    const z = this.cam.zoom;
    const ts = TILE_SIZE;
    const full = this.map.size * ts;

    ctx.fillStyle = '#090604';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    ctx.translate(w / 2 + sx, h / 2 + sy);
    ctx.scale(z, z);
    ctx.translate(-this.cam.x, -this.cam.y);

    // 1. Terreno fotorrealista pré-renderizado
    ctx.drawImage(this.terrainCanvas, 0, 0);

    // 2. Marcas no chão (esteiras e crateras)
    for (const d of this.decals) {
      const alpha = Math.min(0.6, (d.life / d.maxLife) * 0.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(d.x * ts, d.y * ts);
      if (d.kind === 'crater') {
        const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
        cg.addColorStop(0, '#140d08');
        cg.addColorStop(0.6, '#2e2015');
        cg.addColorStop(1, 'rgba(46,32,21,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.rotate(d.angle);
        ctx.fillStyle = 'rgba(72, 48, 20, 0.55)';
        ctx.fillRect(-4, -7, 7, 2.5);
        ctx.fillRect(-4, 4.5, 7, 2.5);
      }
      ctx.restore();
    }

    // 3. Indicadores holográficos de ordem (mover/atacar)
    for (const om of this.orderMarkers) {
      const p = 1 - om.life / om.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = om.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(om.x * ts, om.y * ts, 6 + p * 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3b. Zona holográfica de posicionamento sob edifícios e unidades (mantém sprites 3D 100% nítidos!)
    if (this.placingBuilding) {
      const N = this.map.size;
      const pulse = 0.17 + 0.08 * Math.sin(this.elapsed * 6);
      for (const b of this.buildings) {
        if (b.team !== 0 || b.hp <= 0) continue;
        const x0 = Math.max(0, b.tx - 4);
        const x1 = Math.min(N - 1, b.tx + b.w + 3);
        const y0 = Math.max(0, b.ty - 4);
        const y1 = Math.min(N - 1, b.ty + b.h + 3);
        for (let ty = y0; ty <= y1; ty++) {
          for (let tx = x0; tx <= x1; tx++) {
            const tile = this.map.getTile(tx, ty);
            if (tile !== TERRAIN.ROCK && tile !== TERRAIN.CONCRETE) continue;
            const occ = this.buildings.some((ob) => ob.hp > 0 && tx >= ob.tx && tx < ob.tx + ob.w && ty >= ob.ty && ty < ob.ty + ob.h);
            if (occ) continue;
            ctx.fillStyle = `rgba(70, 240, 140, ${pulse})`;
            ctx.fillRect(tx * ts + 1, ty * ts + 1, ts - 2, ts - 2);
          }
        }
      }
    }

    // 4. Edifícios
    for (const b of this.buildings) {
      if (!this.isRectExplored(b.tx, b.ty, b.w, b.h)) continue;
      const px = b.tx * ts;
      const py = b.ty * ts;
      drawBuildingSprite(
        ctx,
        b.type,
        px,
        py,
        b.w * ts,
        b.h * ts,
        b.house.color,
        b.house.colorDark,
        this.elapsed,
        false,
        b.turretAngle
      );

      if (b === this.selectedBuilding || b.hp < b.maxHp) {
        this.drawHpBar(ctx, px + 3, py - 7, b.w * ts - 6, b.hp / b.maxHp, b === this.selectedBuilding);
      }
      if (b === this.selectedBuilding) {
        ctx.strokeStyle = '#ffdf85';
        ctx.lineWidth = 2;
        roundRectPath(ctx, px - 2, py - 2, b.w * ts + 4, b.h * ts + 4, 6);
        ctx.stroke();
      }
    }

    // 5. Ponto de Encontro (Rally Point)
    if (this.rallyPoint) {
      const rx = this.rallyPoint.x * ts;
      const ry = this.rallyPoint.y * ts;
      ctx.strokeStyle = '#52ff98';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx, ry - 22);
      ctx.stroke();
      ctx.fillStyle = '#52ff98';
      ctx.beginPath();
      ctx.moveTo(rx, ry - 22);
      ctx.lineTo(rx + 13, ry - 17);
      ctx.lineTo(rx, ry - 12);
      ctx.fill();
    }

    // 6. Shai-Hulud (Verme da Areia multi-segmento 3D-style)
    if (this.worm.state !== 'retreat' && this.isVisibleToPlayer(this.worm.x, this.worm.y)) {
      // Anéis traseiros
      for (let i = this.worm.segments.length - 1; i >= 0; i--) {
        const seg = this.worm.segments[i];
        const r = 16 - i * 1.4;
        const sg = ctx.createRadialGradient(seg.x * ts - 3, seg.y * ts - 3, 2, seg.x * ts, seg.y * ts, r);
        sg.addColorStop(0, '#9c7344');
        sg.addColorStop(1, '#3d2814');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(seg.x * ts, seg.y * ts, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cabeça e mandíbula
      const wx = this.worm.x * ts;
      const wy = this.worm.y * ts;
      const pulse = 1 + 0.14 * Math.sin(this.elapsed * 9);
      ctx.strokeStyle = 'rgba(245, 198, 120, 0.42)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wx, wy, 26 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      const hg = ctx.createRadialGradient(wx - 4, wy - 4, 2, wx, wy, 19);
      hg.addColorStop(0, '#b38552');
      hg.addColorStop(1, '#3b2410');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(wx, wy, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#140603';
      ctx.beginPath();
      ctx.arc(wx, wy, 9.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Unidades terrestres
    for (const u of this.units) {
      if (u.airlifted) continue;
      if (u.team !== 0 && !this.isVisibleToPlayer(u.x, u.y)) continue;
      const ux = u.x * ts;
      const uy = u.y * ts;

      if (u.selected) {
        ctx.save();
        ctx.strokeStyle = '#6bff9f';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(ux, uy, 19, this.elapsed * 1.5, this.elapsed * 1.5 + Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      drawUnitSprite(
        ctx,
        u.type,
        ux,
        uy,
        u.angle,
        u.turretAngle,
        this.teams[u.team].house.color,
        this.teams[u.team].house.colorDark,
        30,
        u.isHarvester ? u.spiceCarried / u.maxSpice : 0,
        u.recoil
      );

      if (u.selected || u.hp < u.maxHp) {
        this.drawHpBar(ctx, ux - 15, uy - 22, 30, u.hp / u.maxHp, u.selected);
      }

      if (u.rank > 0) {
        ctx.fillStyle = '#ffe066';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('★'.repeat(u.rank), ux, uy - 25);
      }
    }

    // 8. Projéteis com rastros luminosos (Tracers)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.projectiles) {
      const col =
        p.kind === 'sonic'
          ? '#82e0ff'
          : p.kind === 'gas'
          ? '#7bff66'
          : p.kind === 'missile'
          ? '#ff7033'
          : '#ffdf78';
      ctx.strokeStyle = col;
      ctx.lineWidth = p.kind === 'sonic' ? 4 : p.kind === 'mg' ? 1.8 : 2.8;
      ctx.beginPath();
      ctx.moveTo(p.px * ts, p.py * ts);
      ctx.lineTo(p.x * ts, p.y * ts);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x * ts, p.y * ts, p.kind === 'sonic' ? 4.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 9. Partículas (fumaça normal + fogo/explosões aditivas)
    for (const pt of this.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (pt.additive) ctx.globalCompositeOperation = 'lighter';
      if (pt.isRing) {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(pt.x * ts, pt.y * ts, pt.size * (1.45 - alpha), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x * ts, pt.y * ts, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 10. Ornitópteros Carryall (voam acima de tudo!)
    for (const c of this.carryalls) {
      if (c.team !== 0 && !this.isVisibleToPlayer(c.x, c.y)) continue;
      drawCarryallSprite(
        ctx,
        c.x * ts,
        c.y * ts,
        c.angle,
        c.house.color,
        c.house.colorDark,
        this.elapsed,
        c.state === 'deliver_ref' || c.state === 'deliver_spice'
      );
    }

    // 11. Textos flutuantes (+₡, ★ PROMOVIDO!)
    ctx.font = 'bold 12px "Share Tech Mono", monospace';
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = 'rgba(0,0,0,0.85)';
      ctx.fillText(ft.text, ft.x * ts + 1, ft.y * ts + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x * ts, ft.y * ts);
    }
    ctx.globalAlpha = 1;

    // 12. Névoa de Guerra suave 2026 (interpolação bilinear sem quadrados!)
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.fogCanvas, 0, 0, full, full);
    ctx.restore();

    // 13. Moldura de preview da posição sob o cursor/toque
    if (this.placingBuilding && this.hoverTile) {
      const def = BUILDINGS[this.placingBuilding];
      const { tx, ty } = this.hoverTile;
      const valid = this.map.canPlaceBuilding(tx, ty, def.w, def.h, 0, this.buildings);
      ctx.fillStyle = valid ? 'rgba(60, 245, 130, 0.32)' : 'rgba(235, 64, 52, 0.42)';
      roundRectPath(ctx, tx * ts, ty * ts, def.w * ts, def.h * ts, 5);
      ctx.fill();
      ctx.strokeStyle = valid ? '#62ff9f' : '#ff5447';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    ctx.restore();

    // 14. Iluminação Cinematográfica de Arrakis + Vento + Vinheta sutil
    ctx.save();
    const sunGrad = ctx.createRadialGradient(w * 0.12, h * 0.08, 10, w * 0.12, h * 0.08, Math.max(w, h) * 0.85);
    sunGrad.addColorStop(0, 'rgba(255, 200, 110, 0.12)');
    sunGrad.addColorStop(0.5, 'rgba(255, 165, 65, 0.03)');
    sunGrad.addColorStop(1, 'rgba(8, 4, 2, 0.28)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h);

    if (this.sandstorm.active) {
      ctx.fillStyle = 'rgba(215, 128, 40, 0.18)';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.strokeStyle = this.sandstorm.active ? 'rgba(255, 214, 145, 0.36)' : 'rgba(255, 225, 175, 0.11)';
    ctx.lineWidth = this.sandstorm.active ? 2 : 1;
    for (const wp of this.windWisps) {
      ctx.beginPath();
      ctx.moveTo(wp.x * w, wp.y * h);
      ctx.lineTo(wp.x * w + wp.len, wp.y * h + wp.len * 0.22);
      ctx.stroke();
    }
    ctx.restore();

    // Caixa de seleção na tela
    if (this.dragBox) {
      const x = Math.min(this.dragBox.x0, this.dragBox.x1);
      const y = Math.min(this.dragBox.y0, this.dragBox.y1);
      const bw = Math.abs(this.dragBox.x1 - this.dragBox.x0);
      const bh = Math.abs(this.dragBox.y1 - this.dragBox.y0);
      ctx.strokeStyle = '#7aff95';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, bw, bh);
      ctx.fillStyle = 'rgba(122, 255, 149, 0.14)';
      ctx.fillRect(x, y, bw, bh);
    }

    this.renderMinimap(minimapCanvas, w, h);
  }

  isRectExplored(tx, ty, w, h) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        if (this.map.inBounds(tx + dx, ty + dy) && this.map.fog[this.map.idx(tx + dx, ty + dy)] > 0) {
          return true;
        }
      }
    }
    return false;
  }

  drawHpBar(ctx, x, y, w, ratio, bright) {
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    roundRectPath(ctx, x, y, w, 4.5, 2);
    ctx.fill();
    ctx.fillStyle = ratio > 0.5 ? '#3cd070' : ratio > 0.25 ? '#f0a830' : '#e04438';
    roundRectPath(ctx, x, y, Math.max(2, w * Math.max(0, ratio)), 4.5, 2);
    ctx.fill();
    if (bright) {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 0.7;
      roundRectPath(ctx, x, y, w, 4.5, 2);
      ctx.stroke();
    }
  }

  renderMinimap(mc, viewW = 390, viewH = 650) {
    if (!this.hasRadarPowered(0)) return;
    const mctx = mc.getContext('2d');
    const N = this.map.size;
    const mw = mc.width;
    const scale = mw / N;

    mctx.fillStyle = '#080604';
    mctx.fillRect(0, 0, mw, mw);

    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const i = y * N + x;
        const f = this.map.fog[i];
        if (f === 0) continue;
        const t = this.map.tiles[i];
        mctx.fillStyle =
          t === TERRAIN.ROCK || t === TERRAIN.CONCRETE
            ? '#4d4137'
            : t === TERRAIN.SPICE_LIGHT || t === TERRAIN.SPICE_THICK
            ? '#e0761f'
            : '#a87d43';
        mctx.fillRect(x * scale, y * scale, Math.ceil(scale), Math.ceil(scale));
      }
    }

    for (const b of this.buildings) {
      if (b.team !== 0 && !this.isRectExplored(b.tx, b.ty, b.w, b.h)) continue;
      mctx.fillStyle = this.teams[b.team].house.colorLight;
      mctx.fillRect(b.tx * scale, b.ty * scale, Math.max(2, b.w * scale), Math.max(2, b.h * scale));
    }

    for (const u of this.units) {
      if (u.team !== 0 && !this.isVisibleToPlayer(u.x, u.y)) continue;
      mctx.fillStyle = u.team === 0 ? '#ffffff' : '#ff4c3b';
      mctx.fillRect(u.x * scale - 1, u.y * scale - 1, 2.5, 2.5);
    }

    if (this.worm.state !== 'retreat' && this.isVisibleToPlayer(this.worm.x, this.worm.y)) {
      mctx.fillStyle = '#ffe600';
      mctx.fillRect(this.worm.x * scale - 2, this.worm.y * scale - 2, 4, 4);
    }

    for (const pg of this.minimapPings) {
      const r = (1 - pg.life / 2.2) * 14 + 3;
      mctx.strokeStyle = '#ff3b30';
      mctx.lineWidth = 1.5;
      mctx.beginPath();
      mctx.arc(pg.x * scale, pg.y * scale, r, 0, Math.PI * 2);
      mctx.stroke();
    }

    const camTx = (this.cam.x - viewW / 2 / this.cam.zoom) / TILE_SIZE;
    const camTy = (this.cam.y - viewH / 2 / this.cam.zoom) / TILE_SIZE;
    const camW = viewW / this.cam.zoom / TILE_SIZE;
    const camH = viewH / this.cam.zoom / TILE_SIZE;
    mctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    mctx.lineWidth = 1;
    mctx.strokeRect(camTx * scale, camTy * scale, camW * scale, camH * scale);
  }
}
