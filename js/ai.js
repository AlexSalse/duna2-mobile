// IA da Casa rival com graduação de dificuldade em 4 níveis e escalada progressiva por fases

class EnemyAI {
  constructor(team, house, difficultyId) {
    this.team = team;
    this.house = house;
    this.cfg = DIFFICULTIES[difficultyId] || DIFFICULTIES.commander;
    this.thinkTimer = 2.5;
    this.attackTimer = this.cfg.aiFirstWave;
    this.waveCount = 0;
  }

  update(dt, game) {
    const tState = game.teams[this.team];
    const myBuildings = game.buildings.filter((b) => b.team === this.team && b.hp > 0);
    if (myBuildings.length === 0) return;

    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = 2.4 / this.cfg.aiRate;
      this.manageEconomyAndBuild(game, tState, myBuildings);
      this.manageProduction(game, tState, myBuildings);
    }

    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.waveCount++;
      this.attackTimer = this.cfg.aiWaveGap;
      this.launchAttackWave(game);
    }
  }

  hasBuilding(myBuildings, type) {
    return myBuildings.some((b) => b.type === type);
  }

  manageEconomyAndBuild(game, tState, myBuildings) {
    const conyard = myBuildings.find((b) => b.type === 'conyard');
    if (!conyard) return;

    const isEasy = this.cfg.id === 'recruit';
    const isMid = this.cfg.id === 'commander';

    let want = null;
    if (tState.power < 15 || !this.hasBuilding(myBuildings, 'windtrap')) {
      want = 'windtrap';
    } else if (!this.hasBuilding(myBuildings, 'refinery')) {
      want = 'refinery';
    } else if (!this.hasBuilding(myBuildings, 'barracks')) {
      want = 'barracks';
    } else if (!this.hasBuilding(myBuildings, 'light_factory')) {
      want = 'light_factory';
    } else if (myBuildings.filter((b) => b.type === 'turret').length < (isEasy ? 1 : 2)) {
      want = 'turret';
    } else if (!isEasy && !this.hasBuilding(myBuildings, 'heavy_factory') && game.elapsed > (isMid ? 110 : 50)) {
      want = 'heavy_factory';
    } else if (!isEasy && !isMid && myBuildings.filter((b) => b.type === 'refinery').length < 2) {
      want = 'refinery';
    } else if (!isEasy && !this.hasBuilding(myBuildings, 'radar')) {
      want = 'radar';
    } else if (this.cfg.id === 'emperor' && myBuildings.filter((b) => b.type === 'rocket_turret').length < 2) {
      want = 'rocket_turret';
    }

    if (!want) return;
    const def = BUILDINGS[want];
    if (tState.credits < def.cost) return;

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
    if (myUnits.length >= this.cfg.aiMaxUnits) return;

    const harvesters = myUnits.filter((u) => u.isHarvester).length;
    const hasHeavy = this.hasBuilding(myBuildings, 'heavy_factory');
    const hasLight = this.hasBuilding(myBuildings, 'light_factory');
    const hasBarracks = this.hasBuilding(myBuildings, 'barracks');

    if (hasHeavy && harvesters < 2 && this.cfg.id !== 'recruit' && tState.credits >= UNITS.harvester.cost) {
      tState.credits -= UNITS.harvester.cost;
      game.spawnUnitFromFactory('harvester', this.team);
      return;
    }

    // Escalada progressiva por fases (evita tanques pesados no começo em níveis mais fáceis)
    const pool = [];
    if (hasBarracks) pool.push('infantry', 'trooper');
    if (hasLight) pool.push('trike', 'quad');
    if (hasHeavy && (this.waveCount >= 1 || this.cfg.id === 'emperor')) {
      pool.push('tank', 'tank');
      if (this.waveCount >= 2 || this.cfg.id === 'emperor') {
        pool.push('siege_tank', 'missile_tank');
      }
      if (this.waveCount >= 3 || (this.cfg.id === 'emperor' && this.waveCount >= 1)) {
        pool.push(this.house.specialUnit);
      }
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
    const minWave = this.cfg.id === 'recruit' ? 2 : 3;
    if (fighters.length < minWave) return;

    const playerTargets = game.buildings.filter((b) => b.team === 0 && b.hp > 0);
    if (playerTargets.length === 0) return;

    const target = playerTargets[Math.floor(Math.random() * playerTargets.length)];
    const maxCap = this.cfg.id === 'recruit' ? 3 : this.cfg.id === 'commander' ? 5 : 12;
    const sendCount = Math.min(maxCap, Math.max(minWave, Math.floor(fighters.length * this.cfg.aiWaveRatio)));

    for (let i = 0; i < sendCount; i++) {
      const u = fighters[i];
      u.moveTarget = { x: target.cx, y: target.cy };
      u.attackMove = true;
    }

    if (this.waveCount === 1) {
      game.notify(`⚠ Batedores da ${this.house.name} avançando!`, true);
    }
  }
}
