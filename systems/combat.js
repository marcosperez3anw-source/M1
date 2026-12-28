export class CombatSystem {
  constructor(options = {}) {
    this.mode = options.mode ?? '1v1';
    this.matchDuration = options.matchDuration ?? 120; // 2 minutos
    this.killsToWin = options.killsToWin ?? 3; // 3 eliminaciones
    this.friendlyFire = options.friendlyFire ?? false;

    this.attackDamage = options.attackDamage ?? 34;
    this.attackRange = options.attackRange ?? 2.15;
    this.attackArcCos = options.attackArcCos ?? 0.25; // ~75° a cada lado
    this.attackCooldown = options.attackCooldown ?? 0.55;
    this.knockbackForce = options.knockbackForce ?? 7.5;
    this.respawnDelay = options.respawnDelay ?? 2.2;
    this.spawnInvulnTime = options.spawnInvulnTime ?? 1.2;

    this.timeLeft = this.matchDuration;
    this.status = 'idle'; // 'idle' | 'playing' | 'finished'
    this.winnerTeam = null;
    this.winReason = null; // 'kills' | 'time' | 'draw'

    this.teamKills = { 0: 0, 1: 0 };
    this.fighters = [];
    this._runtime = new Map();
    this._events = [];
    this._lastColliders = [];
  }

  startMatch(fighters, mode = this.mode) {
    this.mode = mode;
    this.fighters = Array.isArray(fighters) ? fighters : [];
    this.timeLeft = this.matchDuration;
    this.status = 'playing';
    this.winnerTeam = null;
    this.winReason = null;
    this.teamKills = { 0: 0, 1: 0 };
    this._events = [];
    this._lastColliders = [];
    this._runtime.clear();

    this.fighters.forEach((f, idx) => {
      if (!f) return;
      if (f.id === undefined || f.id === null) {
        f.id = `fighter_${idx}`;
      }
      const maxHp = f.maxHp ?? 100;
      f.maxHp = maxHp;
      f.hp = maxHp;
      f.alive = true;

      this._runtime.set(f.id, {
        cooldown: 0,
        respawnTimer: 0,
        invulnTimer: this.spawnInvulnTime,
        spawnPos: {
          x: f.position?.x ?? 0,
          y: f.position?.y ?? 0,
          z: f.position?.z ?? 0,
        },
        kills: 0,
        deaths: 0,
      });
    });
  }

  resetMatch(mode = this.mode) {
    this.startMatch(this.fighters, mode);
  }

  setFighterSpawn(fighterId, pos) {
    const rt = this._runtime.get(fighterId);
    if (!rt || !pos) return;
    rt.spawnPos = { x: pos.x ?? 0, y: pos.y ?? 0, z: pos.z ?? 0 };
  }

  requestAttack(attacker, colliders = this._lastColliders) {
    if (this.status !== 'playing') return false;
    const rt = this._runtime.get(attacker?.id);
    if (!rt || !attacker.alive || rt.cooldown > 0) return false;

    rt.cooldown = this.attackCooldown;
    if (typeof attacker.triggerAttack === 'function') {
      attacker.triggerAttack();
    }

    this._events.push({ type: 'attack', attackerId: attacker.id, team: attacker.team });
    this._resolveMeleeHits(attacker, colliders);
    return true;
  }

  _segmentIntersectsAabb2D(ax, az, bx, bz, col) {
    const minX = col.x - col.halfW;
    const maxX = col.x + col.halfW;
    const minZ = col.z - col.halfD;
    const maxZ = col.z + col.halfD;

    let t0 = 0;
    let t1 = 1;
    const dx = bx - ax;
    const dz = bz - az;

    const checks = [
      [-dx, ax - minX],
      [dx, maxX - ax],
      [-dz, az - minZ],
      [dz, maxZ - az],
    ];

    for (const [p, q] of checks) {
      if (Math.abs(p) < 1e-7) {
        if (q < 0) return false;
      } else {
        const r = q / p;
        if (p < 0) {
          if (r > t1) return false;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return false;
          if (r < t1) t1 = r;
        }
      }
    }
    return t0 <= t1;
  }

  _isBlockedByColliders(aPos, bPos, colliders) {
    if (!Array.isArray(colliders) || colliders.length === 0) return false;
    for (const col of colliders) {
      if (col && typeof col.halfW === 'number' && typeof col.halfD === 'number') {
        if (this._segmentIntersectsAabb2D(aPos.x, aPos.z, bPos.x, bPos.z, col)) {
          return true;
        }
      }
    }
    return false;
  }

  _resolveMeleeHits(attacker, colliders) {
    const aPos = attacker.position;
    if (!aPos) return;

    const facing = attacker.facing ?? 0;
    const dirX = Math.sin(facing);
    const dirZ = Math.cos(facing);

    for (const target of this.fighters) {
      if (!target || target.id === attacker.id || !target.alive) continue;
      if (!this.friendlyFire && target.team === attacker.team) continue;

      const tRt = this._runtime.get(target.id);
      if (!tRt || tRt.invulnTimer > 0) continue;

      const tPos = target.position;
      if (!tPos) continue;

      const dx = tPos.x - aPos.x;
      const dz = tPos.z - aPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > this.attackRange) continue;

      if (dist > 0.001) {
        const dot = (dx / dist) * dirX + (dz / dist) * dirZ;
        if (dot < this.attackArcCos) continue;
      }

      if (this._isBlockedByColliders(aPos, tPos, colliders)) {
        continue;
      }

      this._applyDamage(attacker, target, this.attackDamage, dx, dz, dist);
    }
  }

  _applyDamage(attacker, target, amount, dx, dz, dist) {
    target.hp = Math.max(0, (target.hp ?? 100) - amount);

    if (target.velocity && dist > 0.001) {
      target.velocity.x += (dx / dist) * this.knockbackForce;
      target.velocity.z += (dz / dist) * this.knockbackForce;
    }

    this._events.push({
      type: 'hit',
      attackerId: attacker.id,
      targetId: target.id,
      damage: amount,
      hp: target.hp,
    });

    if (target.hp <= 0 && target.alive) {
      target.alive = false;

      const aRt = this._runtime.get(attacker.id);
      const tRt = this._runtime.get(target.id);
      if (aRt) aRt.kills += 1;
      if (tRt) {
        tRt.deaths += 1;
        tRt.respawnTimer = this.respawnDelay;
      }

      const killerTeam = typeof attacker.team === 'number' ? attacker.team : 0;
      this.teamKills[killerTeam] = (this.teamKills[killerTeam] ?? 0) + 1;

      this._events.push({
        type: 'kill',
        attackerId: attacker.id,
        targetId: target.id,
        team: killerTeam,
        teamKills: { ...this.teamKills },
      });

      if (this.teamKills[killerTeam] >= this.killsToWin) {
        this.status = 'finished';
        this.winnerTeam = killerTeam;
        this.winReason = 'kills';
        this._events.push({ type: 'match_end', winnerTeam: killerTeam, reason: 'kills' });
      }
    }
  }

  update(dt, colliders = []) {
    this._lastColliders = Array.isArray(colliders) ? colliders : [];
    const delta = Math.max(0, dt ?? 0);

    if (this.status !== 'playing') {
      return this.getSnapshot();
    }

    this.timeLeft = Math.max(0, this.timeLeft - delta);

    for (const f of this.fighters) {
      if (!f) continue;
      const rt = this._runtime.get(f.id);
      if (!rt) continue;

      if (rt.cooldown > 0) rt.cooldown = Math.max(0, rt.cooldown - delta);
      if (rt.invulnTimer > 0) rt.invulnTimer = Math.max(0, rt.invulnTimer - delta);

      if (!f.alive) {
        rt.respawnTimer -= delta;
        if (rt.respawnTimer <= 0) {
          f.hp = f.maxHp ?? 100;
          f.alive = true;
          rt.invulnTimer = this.spawnInvulnTime;
          if (f.position) {
            f.position.x = rt.spawnPos.x;
            f.position.y = rt.spawnPos.y;
            f.position.z = rt.spawnPos.z;
          }
          if (f.velocity) {
            f.velocity.x = 0;
            f.velocity.y = 0;
            f.velocity.z = 0;
          }
          this._events.push({ type: 'respawn', fighterId: f.id, team: f.team });
        }
      }
    }

    if (this.timeLeft <= 0 && this.status === 'playing') {
      this.status = 'finished';
      if (this.teamKills[0] > this.teamKills[1]) {
        this.winnerTeam = 0;
        this.winReason = 'time';
      } else if (this.teamKills[1] > this.teamKills[0]) {
        this.winnerTeam = 1;
        this.winReason = 'time';
      } else {
        this.winnerTeam = null;
        this.winReason = 'draw';
      }
      this._events.push({
        type: 'match_end',
        winnerTeam: this.winnerTeam,
        reason: this.winReason,
      });
    }

    return this.getSnapshot();
  }

  consumeEvents() {
    const out = this._events;
    this._events = [];
    return out;
  }

  getSnapshot() {
    return {
      mode: this.mode,
      status: this.status,
      timeLeft: this.timeLeft,
      killsToWin: this.killsToWin,
      teamKills: { ...this.teamKills },
      winnerTeam: this.winnerTeam,
      winReason: this.winReason,
    };
  }
}
