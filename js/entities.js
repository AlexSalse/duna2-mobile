// Entidades 2026: Edifícios, Unidades, Colheitadeiras Aleatórias, Carryalls (Ornitópteros), Projéteis, Partículas e Shai-Hulud

let NEXT_ENTITY_ID = 1;

class Building {
  constructor(type, tx, ty, team, house, hpRatio = 1) {
    const def = BUILDINGS[type];
    this.id = NEXT_ENTITY_ID++;
    this.type = type;
    this.tx = tx;
    this.ty = ty;
    this.w = def.w;
    this.h = def.h;
    this.team = team;
    this.house = house;
    this.maxHp = def.hp;
    this.hp = Math.max(40, Math.round(def.hp * hpRatio));
    this.level = 1;
    this.repairing = false;
    this.fireCd = 0;
    this.turretAngle = -Math.PI / 2;
    this.cx = tx + this.w / 2;
    this.cy = ty + this.h / 2;
    this.smokeTick = 0;
  }

  update(dt, game) {
    if (this.hp <= 0) return;
    const def = BUILDINGS[this.type];
    const teamState = game.teams[this.team];

    // Fumaça e faíscas realistas quando danificado (<55% HP)
    if (this.hp < this.maxHp * 0.55) {
      this.smokeTick -= dt;
      if (this.smokeTick <= 0) {
        this.smokeTick = 0.18 + Math.random() * 0.2;
        const ox = this.cx + (Math.random() - 0.5) * this.w * 0.6;
        const oy = this.cy + (Math.random() - 0.5) * this.h * 0.6;
        game.particles.push(new Particle(ox, oy, 'rgba(32,28,25,0.75)', 1.1, 7, false, true));
        if (this.hp < this.maxHp * 0.3 && Math.random() < 0.45) {
          game.particles.push(new Particle(ox, oy, '#ff7b1c', 0.4, 3.5, false, false, true));
        }
      }
    }

    // Auto-reparo pago
    if (this.repairing && this.hp < this.maxHp) {
      const heal = 38 * dt;
      const cost = heal * 0.22;
      if (teamState.credits >= cost) {
        teamState.credits -= cost;
        this.hp = Math.min(this.maxHp, this.hp + heal);
      } else {
        this.repairing = false;
      }
    } else if (this.hp >= this.maxHp) {
      this.repairing = false;
    }

    // Oficina repara veículos aliados próximos
    if (this.type === 'repair' && teamState.power >= 0) {
      for (const u of game.units) {
        if (u.hp > 0 && u.team === this.team && !u.isInfantry && u.hp < u.maxHp) {
          const d = Math.hypot(u.x - this.cx, u.y - this.cy);
          if (d <= 3.8) {
            u.hp = Math.min(u.maxHp, u.hp + 28 * dt);
          }
        }
      }
    }

    // Torres de defesa (requer energia >= 0)
    if ((this.type === 'turret' || this.type === 'rocket_turret') && teamState.power >= 0) {
      if (this.fireCd > 0) this.fireCd -= dt;
      if (this.fireCd <= 0) {
        const target = game.findNearestEnemy(this.cx, this.cy, this.team, def.range);
        if (target) {
          const tx = target.x !== undefined ? target.x : target.cx;
          const ty = target.y !== undefined ? target.y : target.cy;
          this.turretAngle = Math.atan2(ty - this.cy, tx - this.cx);
          this.fireCd = def.cooldown;
          const isRocket = this.type === 'rocket_turret';
          game.spawnProjectile(
            this.cx + Math.cos(this.turretAngle) * 0.45,
            this.cy + Math.sin(this.turretAngle) * 0.45,
            target,
            def.damage,
            isRocket ? 'missile' : 'cannon',
            this.team,
            def.splash || 0
          );
          game.particles.push(
            new Particle(
              this.cx + Math.cos(this.turretAngle) * 0.55,
              this.cy + Math.sin(this.turretAngle) * 0.55,
              '#ffda78',
              0.14,
              8,
              false,
              false,
              true
            )
          );
          if (game.isVisibleToPlayer(this.cx, this.cy)) {
            SFX.shoot(isRocket ? 'missile' : 'cannon');
          }
        }
      }
    }
  }
}

class Unit {
  constructor(type, x, y, team, house) {
    const def = UNITS[type];
    this.id = NEXT_ENTITY_ID++;
    this.type = type;
    this.x = x;
    this.y = y;
    this.team = team;
    this.origTeam = team;
    this.house = house;

    const b = house.bonuses;
    this.maxHp = Math.round(def.hp * (def.isHarvester ? 1 : b.armor));
    this.hp = this.maxHp;
    this.speed = def.speed * b.speed;
    this.range = def.range;
    this.damage = Math.round(def.damage * b.damage);
    this.cooldown = def.cooldown;
    this.sight = def.sight;
    this.isInfantry = !!def.isInfantry;
    this.isHarvester = !!def.isHarvester;
    this.isSaboteur = !!def.isSaboteur;

    this.angle = Math.random() * Math.PI * 2;
    this.turretAngle = this.angle;
    this.selected = false;

    this.rank = 0;
    this.kills = 0;
    this.trackCd = 0;
    this.recoil = 0;
    this.smokeTick = 0;

    this.moveTarget = null;
    this.attackTarget = null;
    this.attackMove = false;
    this.fireCd = 0;
    this.convertedTimer = 0;

    // Harvester (modo aleatório anti-empilhamento + Carryall airlift)
    this.spiceCarried = 0;
    this.maxSpice = def.maxSpice || 0;
    this.harvestState = 'seek'; // seek, harvest, return, manual
    this.harvestSpot = null;
    this.harvestTick = 0;
    this.airlifted = false;
  }

  addKill(game) {
    this.kills++;
    const nextRank = this.kills >= 5 ? 3 : this.kills >= 3 ? 2 : this.kills >= 1 ? 1 : 0;
    if (nextRank > this.rank) {
      this.rank = nextRank;
      this.maxHp = Math.round(this.maxHp * 1.15);
      this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.25));
      this.damage = Math.round(this.damage * 1.15);
      if (this.team === 0) {
        SFX.rankUp();
        game.spawnFloatingText(this.x, this.y - 0.55, '★ PROMOVIDO!', '#ffe066');
      }
    }
  }

  update(dt, game) {
    if (this.hp <= 0) return;

    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 5.5);

    // Fumaça em veículos danificados
    if (!this.isInfantry && !this.airlifted && this.hp < this.maxHp * 0.5) {
      this.smokeTick -= dt;
      if (this.smokeTick <= 0) {
        this.smokeTick = 0.25;
        game.particles.push(new Particle(this.x, this.y, 'rgba(35,30,26,0.7)', 0.85, 5, false, true));
      }
    }

    // Reverter controle mental do Desviador Ordos
    if (this.convertedTimer > 0) {
      this.convertedTimer -= dt;
      if (this.convertedTimer <= 0) {
        this.team = this.origTeam;
        this.attackTarget = null;
      }
    }

    if (this.fireCd > 0) this.fireCd -= dt;

    if (this.isHarvester) {
      if (!this.airlifted) this.updateHarvester(dt, game);
      return;
    }

    // Sabotador explode ao encostar no alvo
    if (this.isSaboteur && this.attackTarget && this.attackTarget.hp > 0) {
      const tx = this.attackTarget.x !== undefined ? this.attackTarget.x : this.attackTarget.cx;
      const ty = this.attackTarget.y !== undefined ? this.attackTarget.y : this.attackTarget.cy;
      if (Math.hypot(tx - this.x, ty - this.y) <= 1.6) {
        this.attackTarget.hp -= this.damage;
        game.spawnExplosion(tx, ty, 2.2);
        SFX.explode(true);
        this.hp = 0;
        return;
      }
    }

    // Verifica alvo atual
    if (this.attackTarget) {
      if (this.attackTarget.hp <= 0 || this.attackTarget.team === this.team) {
        this.attackTarget = null;
      }
    }

    // Auto-aquisição de alvo se parado ou em attack-move
    if (!this.attackTarget && this.damage > 0 && (!this.moveTarget || this.attackMove)) {
      const scanRange = this.range + 2.4;
      const enemy = game.findNearestEnemy(this.x, this.y, this.team, scanRange);
      if (enemy) {
        this.attackTarget = enemy;
      }
    }

    if (this.attackTarget) {
      const tx = this.attackTarget.x !== undefined ? this.attackTarget.x : this.attackTarget.cx;
      const ty = this.attackTarget.y !== undefined ? this.attackTarget.y : this.attackTarget.cy;
      const dist = Math.hypot(tx - this.x, ty - this.y);
      const effectiveRange = this.attackTarget.w ? this.range + 0.8 : this.range;

      if (dist <= effectiveRange) {
        this.turretAngle = Math.atan2(ty - this.y, tx - this.x);
        if (this.fireCd <= 0 && !this.isSaboteur) {
          this.fireCd = this.cooldown;
          this.recoil = 1.0;
          const def = UNITS[this.type];
          const pType =
            def.projType ||
            (this.type === 'missile_tank' || this.type === 'trooper'
              ? 'missile'
              : this.type === 'infantry' || this.type === 'trike'
              ? 'mg'
              : 'cannon');
          const mx = this.x + Math.cos(this.turretAngle) * 0.42;
          const my = this.y + Math.sin(this.turretAngle) * 0.42;
          game.spawnProjectile(
            mx,
            my,
            this.attackTarget,
            this.damage,
            pType,
            this.team,
            def.splash || 0,
            !!def.convertsEnemy,
            this
          );
          // Clarão aditivo do disparo (muzzle flash)
          game.particles.push(
            new Particle(
              mx,
              my,
              pType === 'sonic' ? '#8ce3ff' : pType === 'gas' ? '#7bff66' : '#ffe185',
              0.12,
              pType === 'mg' ? 4 : 7.5,
              false,
              false,
              true
            )
          );
          if (game.isVisibleToPlayer(this.x, this.y)) {
            SFX.shoot(pType);
          }
        }
        return;
      } else {
        this.stepTowards(tx, ty, dt, game);
        return;
      }
    }

    if (this.moveTarget) {
      const arrived = this.stepTowards(this.moveTarget.x, this.moveTarget.y, dt, game);
      if (arrived) {
        this.moveTarget = null;
        this.attackMove = false;
      }
    }
  }

  stepTowards(tx, ty, dt, game) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.2) return true;

    const tile = game.map.getTile(Math.floor(this.x), Math.floor(this.y));
    const terrainMult = tile === TERRAIN.DUNE ? 0.8 : 1.0;
    const step = Math.min(dist, this.speed * terrainMult * dt);

    const nx = this.x + (dx / dist) * step;
    const ny = this.y + (dy / dist) * step;

    this.angle = Math.atan2(dy, dx);
    if (!this.attackTarget) this.turretAngle = this.angle;

    let pushX = 0;
    let pushY = 0;
    for (const o of game.units) {
      if (o === this || o.hp <= 0 || o.airlifted) continue;
      const odx = nx - o.x;
      const ody = ny - o.y;
      const d2 = odx * odx + ody * ody;
      if (d2 > 0.0001 && d2 < 0.56) {
        const d = Math.sqrt(d2);
        const f = (0.75 - d) * 0.52;
        pushX += (odx / d) * f;
        pushY += (ody / d) * f;
      }
    }

    const clampedX = Math.max(0.5, Math.min(game.map.size - 0.5, nx + pushX));
    const clampedY = Math.max(0.5, Math.min(game.map.size - 0.5, ny + pushY));

    // Marcas de esteira + nuvem sutil de poeira na areia
    if (!this.isInfantry && (tile === TERRAIN.SAND || tile === TERRAIN.DUNE || tile === TERRAIN.SPICE_LIGHT || tile === TERRAIN.SPICE_THICK)) {
      this.trackCd -= dt;
      if (this.trackCd <= 0) {
        this.trackCd = 0.2;
        game.spawnDecal(this.x, this.y, 'track', this.angle);
        if (Math.random() < 0.45) {
          game.particles.push(new Particle(this.x, this.y, 'rgba(218, 178, 118, 0.35)', 0.55, 4.5, false, true));
        }
      }
    }

    this.x = clampedX;
    this.y = clampedY;
    return false;
  }

  getOtherHarvesterSpots(game) {
    const list = [];
    for (const u of game.units) {
      if (u === this || !u.isHarvester || u.hp <= 0) continue;
      list.push({ x: u.x, y: u.y });
      if (u.harvestSpot) {
        list.push({ x: u.harvestSpot.tx + 0.5, y: u.harvestSpot.ty + 0.5 });
      }
    }
    return list;
  }

  pickFreshRandomSpice(game) {
    const avoid = this.getOtherHarvesterSpots(game);
    const spot = game.map.findRandomSpice(this.x, this.y, avoid, 40);
    this.harvestSpot = spot;
    return spot;
  }

  depositAtRefinery(ref, game) {
    const teamState = game.teams[this.team];
    const space = Math.max(0, teamState.storage - teamState.credits);
    const deposit = Math.min(this.spiceCarried, Math.max(100, space));
    teamState.credits = Math.min(teamState.storage, teamState.credits + this.spiceCarried);
    teamState.spiceCollected += deposit;
    if (this.team === 0 && this.spiceCarried > 0) {
      game.spawnFloatingText(ref.cx, ref.cy - 0.65, `+₡${Math.round(this.spiceCarried)}`, '#ffd56b');
    }
    this.spiceCarried = 0;
    this.harvestSpot = null;
    this.harvestState = 'seek';
  }

  updateHarvester(dt, game) {
    if (this.moveTarget && this.harvestState === 'manual') {
      const arrived = this.stepTowards(this.moveTarget.x, this.moveTarget.y, dt, game);
      if (arrived) {
        this.moveTarget = null;
        this.harvestSpot = null;
        this.harvestState = 'seek';
      }
      return;
    }

    if (this.spiceCarried >= this.maxSpice) {
      this.harvestState = 'return';
      this.harvestSpot = null;
    }

    if (this.harvestState === 'seek') {
      // Se ainda não tem um ponto reservado ou o ponto secou, sorteia um ponto aleatório LIVRE
      if (!this.harvestSpot || game.map.spice[game.map.idx(this.harvestSpot.tx, this.harvestSpot.ty)] <= 0) {
        this.pickFreshRandomSpice(game);
      }
      if (this.harvestSpot) {
        const arrived = this.stepTowards(this.harvestSpot.tx + 0.5, this.harvestSpot.ty + 0.5, dt, game);
        if (arrived) this.harvestState = 'harvest';
      } else if (this.spiceCarried > 0) {
        this.harvestState = 'return';
      }
    } else if (this.harvestState === 'harvest') {
      const tx = Math.floor(this.x);
      const ty = Math.floor(this.y);
      this.harvestTick += dt;
      if (this.harvestTick >= 0.22) {
        this.harvestTick = 0;
        const taken = game.map.harvestAt(tx, ty, 55);
        if (taken > 0) {
          this.spiceCarried = Math.min(this.maxSpice, this.spiceCarried + taken);
          if (Math.random() < 0.7) {
            game.particles.push(new Particle(this.x, this.y, '#ff8e2b', 0.45, 3.8, false, true));
          }
        } else {
          // Ponto secou: escolhe novo ponto aleatório não ocupado
          this.harvestSpot = null;
          if (this.pickFreshRandomSpice(game)) {
            this.harvestState = 'seek';
          } else if (this.spiceCarried > 0) {
            this.harvestState = 'return';
          }
        }
      }
    } else if (this.harvestState === 'return') {
      const ref = game.findNearestBuilding(this.x, this.y, this.team, 'refinery');
      if (!ref) return;
      const arrived = this.stepTowards(ref.cx, ref.cy + 0.65, dt, game);
      if (arrived) {
        this.depositAtRefinery(ref, game);
      }
    }
  }
}

// Ornitóptero de Transporte Pesado (Carryall): transporta Colheitadeiras em alta velocidade!
class Carryall {
  constructor(x, y, team, house) {
    this.id = NEXT_ENTITY_ID++;
    this.x = x;
    this.y = y;
    this.team = team;
    this.house = house;
    this.angle = 0;
    this.speed = 10.5;
    this.state = 'idle'; // idle, pickup_full, deliver_ref, deliver_spice
    this.targetHarv = null;
    this.targetRef = null;
    this.dropSpot = null;
    this.orbitAngle = Math.random() * Math.PI * 2;
  }

  flyTowards(tx, ty, dt) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.35) return true;
    this.angle = Math.atan2(dy, dx);
    const step = Math.min(dist, this.speed * dt);
    this.x += (dx / dist) * step;
    this.y += (dy / dist) * step;
    return false;
  }

  update(dt, game) {
    const ref = game.findNearestBuilding(this.x, this.y, this.team, 'refinery');
    if (!ref) return;

    if (this.state === 'idle') {
      // Procura uma Colheitadeira cheia voltando de longe para dar carona aérea!
      const candidate = game.units.find(
        (u) =>
          u.team === this.team &&
          u.hp > 0 &&
          u.isHarvester &&
          !u.airlifted &&
          u.harvestState === 'return' &&
          Math.hypot(u.x - ref.cx, u.y - ref.cy) > 3.8 &&
          !game.carryalls.some((c) => c !== this && c.targetHarv === u)
      );

      if (candidate) {
        this.targetHarv = candidate;
        this.targetRef = ref;
        this.state = 'pickup_full';
        if (this.team === 0 && game.isVisibleToPlayer(this.x, this.y)) SFX.airlift();
      } else {
        // Orbita suavemente acima da Refinaria
        this.orbitAngle += dt * 0.9;
        const ox = ref.cx + Math.cos(this.orbitAngle) * 2.2;
        const oy = ref.cy + Math.sin(this.orbitAngle) * 1.6;
        this.flyTowards(ox, oy, dt * 0.45);
      }
    } else if (this.state === 'pickup_full') {
      const h = this.targetHarv;
      if (!h || h.hp <= 0 || h.harvestState !== 'return') {
        this.targetHarv = null;
        this.state = 'idle';
        return;
      }
      if (this.flyTowards(h.x, h.y, dt)) {
        h.airlifted = true;
        this.state = 'deliver_ref';
        if (this.team === 0) SFX.airlift();
      }
    } else if (this.state === 'deliver_ref') {
      const h = this.targetHarv;
      if (!h || h.hp <= 0) {
        this.targetHarv = null;
        this.state = 'idle';
        return;
      }
      h.x = this.x;
      h.y = this.y;
      if (this.flyTowards(ref.cx, ref.cy + 0.5, dt)) {
        // Descarrega instantaneamente e leva para um ponto aleatório de Especiaria!
        h.depositAtRefinery(ref, game);
        const nextSpot = h.pickFreshRandomSpice(game);
        if (nextSpot) {
          this.dropSpot = nextSpot;
          this.state = 'deliver_spice';
        } else {
          h.airlifted = false;
          this.targetHarv = null;
          this.state = 'idle';
        }
      }
    } else if (this.state === 'deliver_spice') {
      const h = this.targetHarv;
      if (!h || h.hp <= 0 || !this.dropSpot) {
        if (h) h.airlifted = false;
        this.targetHarv = null;
        this.state = 'idle';
        return;
      }
      h.x = this.x;
      h.y = this.y;
      if (this.flyTowards(this.dropSpot.tx + 0.5, this.dropSpot.ty + 0.5, dt)) {
        h.x = this.dropSpot.tx + 0.5;
        h.y = this.dropSpot.ty + 0.5;
        h.airlifted = false;
        h.harvestState = 'harvest';
        this.targetHarv = null;
        this.dropSpot = null;
        this.state = 'idle';
      }
    }
  }
}

class Projectile {
  constructor(x, y, target, damage, kind, team, splash = 0, converts = false, attackerUnit = null) {
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.target = target;
    this.tx = target.x !== undefined ? target.x : target.cx;
    this.ty = target.y !== undefined ? target.y : target.cy;
    this.damage = damage;
    this.kind = kind;
    this.team = team;
    this.splash = splash;
    this.converts = converts;
    this.attackerUnit = attackerUnit;
    this.speed = kind === 'missile' ? 10.5 : kind === 'sonic' ? 12 : 16;
    this.alive = true;
  }

  update(dt, game) {
    if (!this.alive) return;
    this.px = this.x;
    this.py = this.y;
    if (this.target && this.target.hp > 0) {
      this.tx = this.target.x !== undefined ? this.target.x : this.target.cx;
      this.ty = this.target.y !== undefined ? this.target.y : this.target.cy;
    }

    const dx = this.tx - this.x;
    const dy = this.ty - this.y;
    const dist = Math.hypot(dx, dy);
    const step = this.speed * dt;

    if (dist <= step) {
      this.alive = false;
      game.applyDamage(
        this.tx,
        this.ty,
        this.damage,
        this.splash,
        this.team,
        this.target,
        this.converts,
        this.attackerUnit
      );
      if (this.kind === 'missile' || this.kind === 'plasma') {
        game.spawnExplosion(this.tx, this.ty, this.splash > 0 ? 1.2 : 0.75);
        if (this.splash > 0.8) game.spawnDecal(this.tx, this.ty, 'crater', 0);
      } else if (this.kind === 'sonic') {
        game.particles.push(new Particle(this.tx, this.ty, '#8ce3ff', 0.38, 18, true, false, true));
      } else if (this.kind === 'gas') {
        game.particles.push(new Particle(this.tx, this.ty, '#72ff6b', 0.65, 16, true, false, true));
      } else {
        game.particles.push(new Particle(this.tx, this.ty, '#ffbe4f', 0.24, 6, false, false, true));
        game.particles.push(new Particle(this.tx, this.ty, 'rgba(60,52,44,0.65)', 0.55, 5, false, true));
      }
    } else {
      this.x += (dx / dist) * step;
      this.y += (dy / dist) * step;
      if (this.kind === 'missile' && Math.random() < 0.75) {
        game.particles.push(new Particle(this.x, this.y, 'rgba(215,210,200,0.55)', 0.35, 3.2, false, true));
      }
    }
  }
}

class Particle {
  constructor(x, y, color, life, size, isRing = false, isSmoke = false, additive = false) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.life = life;
    this.maxLife = life;
    this.size = size;
    this.isRing = isRing;
    this.isSmoke = isSmoke;
    this.additive = additive;
    this.vx = (Math.random() - 0.5) * (isSmoke ? 0.6 : 1.8);
    this.vy = (Math.random() - 0.5) * (isSmoke ? 0.6 : 1.8) - (isSmoke ? 0.55 : 0);
  }

  update(dt) {
    this.life -= dt;
    if (!this.isRing) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.isSmoke) this.size += dt * 4.5;
    }
  }
}

class Sandworm {
  constructor(mapSize) {
    this.x = mapSize * 0.5;
    this.y = mapSize * 0.5;
    this.vx = 0.8;
    this.vy = 0.5;
    this.state = 'roam';
    this.timer = 0;
    this.target = null;
    this.hp = 950;
    this.team = -1;
    this.radius = 0.9;
    this.segments = Array.from({ length: 7 }, () => ({ x: this.x, y: this.y }));
  }

  update(dt, game) {
    if (this.state === 'retreat') {
      this.timer -= dt;
      this.x += this.vx * 3 * dt;
      this.y += this.vy * 3 * dt;
      if (this.timer <= 0) {
        this.state = 'roam';
        this.hp = 950;
        this.x = 10 + Math.random() * (game.map.size - 20);
        this.y = 10 + Math.random() * (game.map.size - 20);
        this.segments.forEach((s) => { s.x = this.x; s.y = this.y; });
      }
      return;
    }

    if (this.hp < 450) {
      this.state = 'retreat';
      this.timer = 18;
      game.notify('Shai-Hulud recuou para as profundezas!');
      return;
    }

    if (!this.target || this.target.hp <= 0 || this.target.airlifted) {
      this.target = null;
      let bestD = 18;
      for (const u of game.units) {
        if (u.hp <= 0 || u.airlifted) continue;
        const t = game.map.getTile(Math.floor(u.x), Math.floor(u.y));
        if (t === TERRAIN.SAND || t === TERRAIN.DUNE || t === TERRAIN.SPICE_LIGHT || t === TERRAIN.SPICE_THICK) {
          const d = Math.hypot(u.x - this.x, u.y - this.y);
          if (d < bestD) {
            bestD = d;
            this.target = u;
          }
        }
      }
    }

    if (this.target) {
      const t = game.map.getTile(Math.floor(this.target.x), Math.floor(this.target.y));
      if (t === TERRAIN.ROCK || t === TERRAIN.CONCRETE) {
        this.target = null;
      } else {
        const dx = this.target.x - this.x;
        const dy = this.target.y - this.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.85) {
          if (this.target.team === 0) {
            game.notify('⚠ Shai-Hulud devorou uma unidade!', true);
          }
          SFX.worm();
          game.shake = Math.max(game.shake, 12);
          game.spawnExplosion(this.target.x, this.target.y, 1.8);
          this.target.hp = 0;
          this.target = null;
          this.state = 'retreat';
          this.timer = 16;
          return;
        }
        this.vx = (dx / d) * 2.1;
        this.vy = (dy / d) * 2.1;
      }
    } else if (Math.random() < 0.02) {
      const a = Math.random() * Math.PI * 2;
      this.vx = Math.cos(a) * 1.1;
      this.vy = Math.sin(a) * 1.1;
    }

    const nx = this.x + this.vx * dt;
    const ny = this.y + this.vy * dt;
    const nextTile = game.map.getTile(Math.floor(nx), Math.floor(ny));
    if (nextTile === TERRAIN.ROCK || nextTile === TERRAIN.CONCRETE || nx < 2 || ny < 2 || nx > game.map.size - 2 || ny > game.map.size - 2) {
      this.vx = -this.vx;
      this.vy = -this.vy;
    } else {
      this.x = nx;
      this.y = ny;
    }

    // Atualiza segmentos ondulantes do corpo do Verme
    let px = this.x;
    let py = this.y;
    for (const seg of this.segments) {
      const dx = px - seg.x;
      const dy = py - seg.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.38) {
        seg.x += (dx / dist) * (dist - 0.38);
        seg.y += (dy / dist) * (dist - 0.38);
      }
      px = seg.x;
      py = seg.y;
    }

    if (Math.random() < 0.35) {
      game.particles.push(new Particle(this.x, this.y, 'rgba(218, 168, 96, 0.55)', 0.65, 6.5, false, true));
    }
  }
}
