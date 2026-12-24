// IA da Casa rival: economia, construção de base, defesa e ondas de ataque

class EnemyAI {
  constructor(team, house, difficulty) {
    this.team = team;
    this.house = house;
    this.difficulty = difficulty;
    this.thinkTimer = 1.5;
    this.attackTimer = difficulty === 'easy' ? 65 : difficulty === 'normal' ? 45 : 30;
    this.waveCount = 0;

    this.rateMult = difficulty === 'easy' ? 0.72 : difficulty === 'normal' ? 1.0 : 1.35;
  }

  update(dt, game) {
    const tState = game.teams[this.team];
    const myBuildings = game.buildings.filter((b) => b.team === this.team && b.hp > 0);
    if (myBuildings.length === 0) return;

    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = 2.2 / this.rateMult;
      this.manageEconomyAndBuild(game, tState, myBuildings);
      this.manageProduction(game, tState, myBuildings);
    }

    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.waveCount++;
      this.attackTimer = this.difficulty === 'easy' ? 50 : this.difficulty === 'normal' ? 36 : 26;
      this.launchAttackWave(game);
    }
  }

  hasBuilding(myBuildings, type) {
    return myBuildings.some((b) => b.type === type);
  }

  manageEconomyAndBuild(game, tState, myBuildings) {
    const conyard = myBuildings.find((b) => b.type === 'conyard');
    if (!conyard) return;

    // Ordem de prioridade clássica
    let want = null;
    if (tState.power < 15 || !this.hasBuilding(myBuildings, 'windtrap')) {
      want = 'windtrap';
    } else if (!this.hasBuilding(myBuildings, 'refinery')) {
      want = 'refinery';
    } else if (!this.hasBuilding(myBuildings, 'barracks')) {
      want = 'barracks';
    } else if (!this.hasBuilding(myBuildings, 'light_factory')) {
      want = 'light_factory';
    } else if (myBuildings.filter((b) => b.type === 'turret').length < 2) {
      want = 'turret';
    } else if (!this.hasBuilding(myBuildings, 'heavy_factory')) {
      want = 'heavy_factory';
    } else if (myBuildings.filter((b) => b.type === 'refinery').length < 2 && this.difficulty !== 'easy') {
      want = 'refinery';
    } else if (!this.hasBuilding(myBuildings, 'radar')) {
      want = 'radar';
    } else if (myBuildings.filter((b) => b.type === 'rocket_turret').length < 2 && this.difficulty !== 'easy') {
      want = 'rocket_turret';
    }

    if (!want) return;
    const def = BUILDINGS[want];
    if (tState.credits < def.cost) return;

    // Procura local válido perto do Pátio de Construção
    for (let attempt = 0; attempt < 24; attempt++) {
      const tx = conyard.tx + Math.floor((Math.random() - 0.5) * 14);
      const ty = conyard.ty + Math.floor((Math.random() - 0.5) * 14);
      if (game.map.canPlaceBuilding(tx, ty, def.w, def.h, this.team, game.buildings)) {
        tState.credits -= def.cost;
        game.placeBuilding(want, tx, ty, this.team, true);
        break;
      }
    }
  }

  manageProduction(game, tState, myBuildings) {
    const myUnits = game.units.filter((u) => u.team === this.team && u.hp > 0);
    const maxUnits = this.difficulty === 'easy' ? 12 : this.difficulty === 'normal' ? 18 : 26;
    if (myUnits.length >= maxUnits) return;

    const harvesters = myUnits.filter((u) => u.isHarvester).length;
    const hasHeavy = this.hasBuilding(myBuildings, 'heavy_factory');
    const hasLight = this.hasBuilding(myBuildings, 'light_factory');
    const hasBarracks = this.hasBuilding(myBuildings, 'barracks');

    if (hasHeavy && harvesters < 2 && tState.credits >= UNITS.harvester.cost) {
      tState.credits -= UNITS.harvester.cost;
      game.spawnUnitFromFactory('harvester', this.team);
      return;
    }

    const pool = [];
    if (hasBarracks) pool.push('infantry', 'trooper');
    if (hasLight) pool.push('trike', 'quad');
    if (hasHeavy) {
      pool.push('tank', 'tank', 'siege_tank', 'missile_tank');
      if (this.waveCount >= 2) pool.push(this.house.specialUnit);
    }
    if (pool.length === 0) return;

    const pick = pool[Math.floor(Math.random() * pool.length)];
    const def = UNITS[pick];
    if (tState.credits >= def.cost) {
      tState.credits -= def.cost;
      game.spawnUnitFromFactory(pick, this.team);
    }
  }

  launchAttackWave(game) {
    const fighters = game.units.filter(
      (u) => u.team === this.team && u.hp > 0 && !u.isHarvester && !u.attackTarget
    );
    if (fighters.length < 3) return;

    const playerTargets = game.buildings.filter((b) => b.team === 0 && b.hp > 0);
    if (playerTargets.length === 0) return;

    const target = playerTargets[Math.floor(Math.random() * playerTargets.length)];
    const sendCount = Math.max(3, Math.floor(fighters.length * 0.7));
    for (let i = 0; i < sendCount; i++) {
      const u = fighters[i];
      u.moveTarget = { x: target.cx, y: target.cy };
      u.attackMove = true;
    }
  }
}
