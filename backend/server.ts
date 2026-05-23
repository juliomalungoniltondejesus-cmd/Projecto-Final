/**
 * AeroMock API — Backend com ciclo de vida realista de voos
 *
 * Cada voo respeita:
 *  - Duração baseada na distância real entre os pares de aeroportos (Haversine + velocidade média)
 *  - Horários de partida dentro de janelas operacionais reais (05:00–23:30 hora de Angola)
 *  - Status calculado em tempo real:
 *      Programado → Check-in (abre 48 h antes) → Embarque (60 min antes) → Em voo → Aterrissado → Concluído
 *  - Check-in fecha 45 min antes da partida
 *  - Atrasos têm estimatedDeparture/estimatedArrival revisados
 *  - Preço dinâmico (yield management): sobe conforme a data de partida se aproxima
 *  - Assentos diminuem automaticamente a cada tick (simulação de vendas contínuas)
 *  - Voos novos são gerados automaticamente para manter sempre ~60 dias de agenda
 *  - Voos concluídos há mais de 6 h são removidos da memória
 */

import express from 'express';
import cors from 'cors';

// =============================================================================
// TYPES
// =============================================================================

export type FlightStatus =
  | 'Programado'   // > 3 h até a partida
  | 'Check-in'     // janela de check-in aberta (48 h → 45 min antes)
  | 'Embarque'     // ≤ 60 min até a partida
  | 'Atrasado'     // partida adiada
  | 'Cancelado'    // cancelado
  | 'Em voo'       // partiu, ainda não chegou
  | 'Aterrissado'  // chegou há menos de 2 h
  | 'Concluído';   // chegou há mais de 2 h

export interface Flight {
  id: string;
  flightNumber: string;
  airline: string;
  origin: string;              // ex: "LAD (Luanda)"
  originIATA: string;          // ex: "LAD"
  destination: string;
  destinationIATA: string;
  terminal: string;
  gate: string;
  departureTime: string;       // ISO — horário programado original
  arrivalTime: string;         // ISO — chegada programada original
  estimatedDeparture: string;  // ISO — pode estar atrasado
  estimatedArrival: string;    // ISO
  checkinOpen: string;         // ISO — 48 h antes
  checkinClose: string;        // ISO — 45 min antes
  boardingTime: string;        // ISO — 60 min antes
  status: FlightStatus;
  delayMinutes: number;
  availableSeats: number;
  totalSeats: number;
  aircraft: string;
  price: number;               // USD — preço base
  currentPrice: number;        // USD — atualizado em tempo real (yield)
  durationMinutes: number;
  routeType: 'internacional' | 'doméstico';
}

export interface Booking {
  id: string;
  flightId: string;
  passengerName: string;
  passengerEmail: string;
  seatNumber: string;
  bookingTime: string;
  checkinDone: boolean;
  boardingPassIssued: boolean;
}

// =============================================================================
// AIRPORT DATA
// =============================================================================

interface Airport {
  iata: string;
  label: string;
  angolan: boolean;
  terminals: string[];
}

const AIRPORTS: Airport[] = [
  { iata: 'LAD', label: 'LAD (Luanda)',         angolan: true,  terminals: ['T1', 'T2'] },
  { iata: 'SDD', label: 'SDD (Lubango)',         angolan: true,  terminals: ['T1'] },
  { iata: 'CAB', label: 'CAB (Cabinda)',         angolan: true,  terminals: ['T1'] },
  { iata: 'CBT', label: 'CBT (Catumbela)',       angolan: true,  terminals: ['T1'] },
  { iata: 'VHC', label: 'VHC (Saurimo)',         angolan: true,  terminals: ['T1'] },
  { iata: 'BUG', label: 'BUG (Benguela)',        angolan: true,  terminals: ['T1'] },
  { iata: 'LIS', label: 'LIS (Lisboa)',          angolan: false, terminals: ['T1', 'T2'] },
  { iata: 'DXB', label: 'DXB (Dubai)',           angolan: false, terminals: ['T1', 'T2', 'T3'] },
  { iata: 'GRU', label: 'GRU (São Paulo)',       angolan: false, terminals: ['T1', 'T2', 'T3'] },
  { iata: 'JFK', label: 'JFK (Nova York)',       angolan: false, terminals: ['T1', 'T4', 'T7'] },
  { iata: 'LHR', label: 'LHR (Londres)',         angolan: false, terminals: ['T2', 'T3', 'T5'] },
  { iata: 'CDG', label: 'CDG (Paris)',           angolan: false, terminals: ['T1', '2E', '2F'] },
  { iata: 'FRA', label: 'FRA (Frankfurt)',       angolan: false, terminals: ['T1', 'T2'] },
  { iata: 'JNB', label: 'JNB (Joanesburgo)',     angolan: false, terminals: ['T1'] },
  { iata: 'CPT', label: 'CPT (Cidade do Cabo)',  angolan: false, terminals: ['T1'] },
];

// Coordenadas (lat, lon)
const COORDS: Record<string, [number, number]> = {
  LAD: [-8.858,  13.231],  SDD: [-14.924, 13.575],  CAB: [-5.597,  12.188],
  CBT: [-12.479, 13.487],  VHC: [-9.689,  20.432],  BUG: [-12.609, 13.404],
  LIS: [38.774,  -9.134],  DXB: [25.253,  55.365],  GRU: [-23.432, -46.469],
  JFK: [40.641,  -73.778], LHR: [51.477,  -0.461],  CDG: [49.009,   2.547],
  FRA: [50.033,   8.570],  JNB: [-26.134, 28.242],  CPT: [-33.969, 18.597],
};

const AIRLINES = [
  { name: 'TAAG Angola Airlines',  prefix: 'DT' },
  { name: 'Fly Angola',            prefix: 'N4' },
  { name: 'SkyAngola',             prefix: 'C9' },
  { name: 'TAP Air Portugal',      prefix: 'TP' },
  { name: 'Emirates',              prefix: 'EK' },
  { name: 'South African Airways', prefix: 'SA' },
  { name: 'Air France',            prefix: 'AF' },
  { name: 'Lufthansa',             prefix: 'LH' },
];

const AIRCRAFT_INTL = ['Boeing 777-200', 'Boeing 787-9', 'Airbus A330-200', 'Airbus A350-900'];
const AIRCRAFT_DOM  = ['ATR 72-600', 'Airbus A320', 'Boeing 737-800'];

// =============================================================================
// MATH / HELPERS
// =============================================================================

function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const lat1 = (a[0] * Math.PI) / 180;
  const lat2 = (b[0] * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/** Realistic flight duration: distance / 850 km/h + 45 min fixed overhead */
function calcDuration(o: string, d: string): number {
  const a = COORDS[o];
  const b = COORDS[d];
  if (!a || !b) return 180;
  return Math.round((haversineKm(a, b) / 850) * 60 + 45);
}

/** Base USD price by flight duration bucket */
function calcBasePrice(dur: number): number {
  if (dur < 90)  return 70  + Math.random() * 60;
  if (dur < 200) return 140 + Math.random() * 100;
  if (dur < 400) return 340 + Math.random() * 180;
  if (dur < 600) return 580 + Math.random() * 280;
  return 880 + Math.random() * 580;
}

/** Yield management: price multiplier based on minutes until departure */
function calcCurrentPrice(base: number, minUntilDep: number): number {
  let mult: number;
  if (minUntilDep > 30 * 24 * 60) mult = 0.85;
  else if (minUntilDep > 14 * 24 * 60) mult = 1.00;
  else if (minUntilDep > 7  * 24 * 60) mult = 1.15;
  else if (minUntilDep > 3  * 24 * 60) mult = 1.35;
  else if (minUntilDep > 1  * 24 * 60) mult = 1.60;
  else if (minUntilDep > 0)             mult = 2.00;
  else                                  mult = 2.20;
  return Math.round(base * mult);
}

/** Fraction of seats already sold, based on how close departure is */
function calcSoldFraction(hoursUntilDep: number): number {
  if (hoursUntilDep > 30 * 24) return 0.08 + Math.random() * 0.18;
  if (hoursUntilDep > 14 * 24) return 0.22 + Math.random() * 0.22;
  if (hoursUntilDep > 7  * 24) return 0.38 + Math.random() * 0.24;
  if (hoursUntilDep > 3  * 24) return 0.52 + Math.random() * 0.24;
  if (hoursUntilDep > 24)      return 0.68 + Math.random() * 0.20;
  return 0.83 + Math.random() * 0.14;
}

function rand<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateSeatNumber(totalSeats: number): string {
  const rows = Math.ceil(totalSeats / 6);
  return `${randInt(1, rows)}${String.fromCharCode(65 + randInt(0, 5))}`;
}

// =============================================================================
// STATUS ENGINE — pure function of flight data + current time
// =============================================================================

function computeStatus(f: Flight, now: Date): FlightStatus {
  if (f.status === 'Cancelado') return 'Cancelado';

  const t              = now.getTime();
  const dep            = new Date(f.estimatedDeparture).getTime();
  const arr            = new Date(f.estimatedArrival).getTime();
  const checkinOpen    = new Date(f.checkinOpen).getTime();
  const checkinClose   = new Date(f.checkinClose).getTime();
  const boarding       = new Date(f.boardingTime).getTime();

  if (t >= arr + 2 * 3_600_000) return 'Concluído';
  if (t >= arr)                  return 'Aterrissado';
  if (t >= dep)                  return 'Em voo';
  if (t >= boarding)             return 'Embarque';
  if (f.delayMinutes > 0 && t >= checkinOpen && t < dep) return 'Atrasado';
  if (t >= checkinOpen && t < checkinClose) return 'Check-in';
  return 'Programado';
}

// =============================================================================
// IN-MEMORY DATABASE
// =============================================================================

const flights  = new Map<string, Flight>();
const bookings = new Map<string, Booking>();
let   flightCounter   = 1000;
let   totalGenerated  = 0;

// =============================================================================
// FLIGHT FACTORY
// =============================================================================

function createFlight(depTime: Date): Flight {
  const angolanAirports = AIRPORTS.filter(a => a.angolan);
  const intlAirports    = AIRPORTS.filter(a => !a.angolan);

  const roll = Math.random();
  let originAp: Airport, destAp: Airport;

  if (roll < 0.44) {
    originAp = rand(angolanAirports);
    destAp   = rand(intlAirports);
  } else if (roll < 0.88) {
    originAp = rand(intlAirports);
    destAp   = rand(angolanAirports);
  } else {
    originAp = rand(angolanAirports);
    destAp   = originAp;
    while (destAp.iata === originAp.iata) destAp = rand(angolanAirports);
  }

  const isDomestic = originAp.angolan && destAp.angolan;
  const airline    = isDomestic ? rand(AIRLINES.slice(0, 3)) : rand(AIRLINES);
  const aircraft   = isDomestic ? rand(AIRCRAFT_DOM) : rand(AIRCRAFT_INTL);

  const duration   = calcDuration(originAp.iata, destAp.iata);
  const arrTime    = new Date(depTime.getTime() + duration * 60_000);

  // Operational disruptions: 70% on-time, 20% delayed, 10% cancelled
  const disruption = Math.random();
  const cancelled  = disruption > 0.90;
  const delay      = cancelled ? 0 : disruption > 0.70 ? randInt(15, 90) : 0;

  const estimatedDep = new Date(depTime.getTime() + delay * 60_000);
  const estimatedArr = new Date(arrTime.getTime()  + delay * 60_000);

  const checkinOpen  = new Date(depTime.getTime() - 48 * 3_600_000);
  const checkinClose = new Date(depTime.getTime() - 45 * 60_000);
  const boardingTime = new Date(depTime.getTime() - 60 * 60_000);

  const terminal = rand(originAp.terminals);
  const gate     = `${terminal.replace('T','').replace(/\D/g,'')}${String.fromCharCode(65 + randInt(0,5))}${randInt(1,30)}`;

  const totalSeats = isDomestic ? rand([72, 78, 100]) : rand([150, 180, 220, 300, 350]);
  const hoursUntil = (depTime.getTime() - Date.now()) / 3_600_000;
  const sold       = cancelled ? 0 : calcSoldFraction(hoursUntil);
  const available  = cancelled ? 0 : Math.max(0, Math.floor(totalSeats * (1 - sold)));

  const base    = Math.round(calcBasePrice(duration));
  const minLeft = (estimatedDep.getTime() - Date.now()) / 60_000;
  const current = calcCurrentPrice(base, minLeft);

  const id = `FL-${++flightCounter}`;
  totalGenerated++;

  return {
    id,
    flightNumber:       `${airline.prefix}${randInt(100, 9999)}`,
    airline:            airline.name,
    origin:             originAp.label,
    originIATA:         originAp.iata,
    destination:        destAp.label,
    destinationIATA:    destAp.iata,
    terminal,
    gate,
    departureTime:      depTime.toISOString(),
    arrivalTime:        arrTime.toISOString(),
    estimatedDeparture: estimatedDep.toISOString(),
    estimatedArrival:   estimatedArr.toISOString(),
    checkinOpen:        checkinOpen.toISOString(),
    checkinClose:       checkinClose.toISOString(),
    boardingTime:       boardingTime.toISOString(),
    status:             cancelled ? 'Cancelado' : 'Programado',
    delayMinutes:       delay,
    availableSeats:     available,
    totalSeats,
    aircraft,
    price:              base,
    currentPrice:       current,
    durationMinutes:    duration,
    routeType:          isDomestic ? 'doméstico' : 'internacional',
  };
}

// =============================================================================
// SCHEDULE SEED — 60 days, 6–10 flights/day
// Angola is UTC+1; operational window 05:00–23:00 local = 04:00–22:00 UTC
// =============================================================================

function seedSchedule(): void {
  const now = new Date();
  for (let day = 0; day < 60; day++) {
    const count = randInt(6, 10);
    for (let j = 0; j < count; j++) {
      const dep = new Date(now);
      dep.setUTCDate(dep.getUTCDate() + day);
      dep.setUTCHours(4 + randInt(0, 18), randInt(0, 11) * 5, 0, 0); // 04–22 UTC = 05–23 AOE
      flights.set(`FL-${flightCounter + 1}`, createFlight(dep));
    }
  }
  console.log(`✅  Seeded ${flights.size} flights across 60 days.`);
}

// =============================================================================
// REAL-TIME TICKER — every 30 s
// =============================================================================

function tick(): void {
  const now = new Date();

  for (const f of flights.values()) {
    // 1. Recompute status
    f.status = computeStatus(f, now);

    // 2. Recompute yield price
    const minLeft    = (new Date(f.estimatedDeparture).getTime() - now.getTime()) / 60_000;
    f.currentPrice   = calcCurrentPrice(f.price, minLeft);

    // 3. Simulate organic seat sales during open check-in window
    if (['Check-in', 'Embarque', 'Atrasado'].includes(f.status)) {
      if (f.availableSeats > 0 && Math.random() < 0.04) {
        f.availableSeats = Math.max(0, f.availableSeats - randInt(1, 3));
      }
    }
  }

  // 4. Purge flights concluded > 6 h ago
  for (const [id, f] of flights.entries()) {
    if (f.status === 'Concluído') {
      const arrTime = new Date(f.estimatedArrival).getTime();
      if (now.getTime() - arrTime > 6 * 3_600_000) flights.delete(id);
    }
  }

  // 5. Top-up: keep 60 days of future flights
  let latestDep = now.getTime();
  for (const f of flights.values()) {
    const t = new Date(f.departureTime).getTime();
    if (t > latestDep) latestDep = t;
  }

  const horizon = now.getTime() + 60 * 24 * 3_600_000;
  if (latestDep < horizon) {
    const daysNeeded = Math.ceil((horizon - latestDep) / (24 * 3_600_000));
    const latestDate = new Date(latestDep);
    for (let d = 1; d <= daysNeeded; d++) {
      const count = randInt(6, 10);
      for (let j = 0; j < count; j++) {
        const dep = new Date(latestDate);
        dep.setUTCDate(dep.getUTCDate() + d);
        dep.setUTCHours(4 + randInt(0, 18), randInt(0, 11) * 5, 0, 0);
        const f = createFlight(dep);
        flights.set(f.id, f);
      }
    }
  }
}

// =============================================================================
// BOOTSTRAP
// =============================================================================

seedSchedule();
tick(); // status pass before first request
setInterval(tick, 30_000);

// =============================================================================
// EXPRESS APP
// =============================================================================

const app  = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

// ---------------------------------------------------------------------------
// GET /api/status — health check + summary
// ---------------------------------------------------------------------------
app.get('/api/status', (_req, res) => {
  const now = new Date();
  const all = Array.from(flights.values());
  all.forEach(f => { f.status = computeStatus(f, now); });

  const byStatus: Record<string, number> = {};
  for (const f of all) byStatus[f.status] = (byStatus[f.status] ?? 0) + 1;

  res.json({
    serverTime:      now.toISOString(),
    uptime:          process.uptime(),
    totalFlights:    all.length,
    totalGenerated,
    totalBookings:   bookings.size,
    flightsByStatus: byStatus,
  });
});

// ---------------------------------------------------------------------------
// GET /api/flights
// Filtros opcionais:
//   ?origin=         — match parcial em IATA ou cidade
//   ?destination=    — match parcial em IATA ou cidade
//   ?date=           — data exata (ISO ou local)
//   ?status=         — ex: "Check-in", "Em voo"
//   ?routeType=      — "doméstico" | "internacional"
//   ?available=true  — apenas voos com assentos livres
// ---------------------------------------------------------------------------
app.get('/api/flights', (req, res) => {
  const { origin, destination, date, status, routeType, available } =
    req.query as Record<string, string | undefined>;
  const now = new Date();

  let result = Array.from(flights.values());
  result.forEach(f => { f.status = computeStatus(f, now); });

  if (origin) {
    const q = origin.toLowerCase();
    result = result.filter(f =>
      f.origin.toLowerCase().includes(q) || f.originIATA.toLowerCase().includes(q));
  }
  if (destination) {
    const q = destination.toLowerCase();
    result = result.filter(f =>
      f.destination.toLowerCase().includes(q) || f.destinationIATA.toLowerCase().includes(q));
  }
  if (date) {
    const d = new Date(date).toDateString();
    result = result.filter(f => new Date(f.departureTime).toDateString() === d);
  }
  if (status) {
    result = result.filter(f => f.status.toLowerCase() === status.toLowerCase());
  }
  if (routeType) {
    result = result.filter(f => f.routeType === routeType.toLowerCase());
  }
  if (available === 'true') {
    result = result.filter(f => f.availableSeats > 0);
  }

  result.sort((a, b) =>
    new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime());

  res.json({ total: result.length, asOf: now.toISOString(), flights: result });
});

// ---------------------------------------------------------------------------
// GET /api/flights/live/board
// Painel em tempo real: voos em fase ativa (check-in, embarque, em voo, etc.)
// ---------------------------------------------------------------------------
app.get('/api/flights/live/board', (_req, res) => {
  const now    = new Date();
  const active: FlightStatus[] = ['Check-in', 'Embarque', 'Em voo', 'Atrasado', 'Aterrissado'];

  const board = Array.from(flights.values())
    .map(f => { f.status = computeStatus(f, now); return f; })
    .filter(f => active.includes(f.status))
    .sort((a, b) =>
      new Date(a.estimatedDeparture).getTime() - new Date(b.estimatedDeparture).getTime());

  res.json({ total: board.length, asOf: now.toISOString(), flights: board });
});

// ---------------------------------------------------------------------------
// GET /api/flights/:id
// ---------------------------------------------------------------------------
app.get('/api/flights/:id', (req, res) => {
  const f = flights.get(req.params.id);
  if (!f) { res.status(404).json({ error: 'Voo não encontrado.' }); return; }

  const now    = new Date();
  f.status     = computeStatus(f, now);
  f.currentPrice = calcCurrentPrice(f.price,
    (new Date(f.estimatedDeparture).getTime() - now.getTime()) / 60_000);

  res.json(f);
});

// ---------------------------------------------------------------------------
// GET /api/bookings
// ---------------------------------------------------------------------------
app.get('/api/bookings', (_req, res) => {
  res.json(Array.from(bookings.values()));
});

// ---------------------------------------------------------------------------
// GET /api/bookings/:id
// ---------------------------------------------------------------------------
app.get('/api/bookings/:id', (req, res) => {
  const b = bookings.get(req.params.id);
  if (!b) { res.status(404).json({ error: 'Reserva não encontrada.' }); return; }
  res.json(b);
});

// ---------------------------------------------------------------------------
// POST /api/bookings — criar reserva
// Body: { flightId, passengerName, passengerEmail }
// Regras:
//   - Voo deve existir e estar em status reservável
//   - Prazo de compra ainda não encerrou (≥ 45 min antes)
//   - Devem existir assentos disponíveis
// ---------------------------------------------------------------------------
app.post('/api/bookings', (req, res) => {
  const { flightId, passengerName, passengerEmail } = req.body ?? {};

  if (!flightId || !passengerName || !passengerEmail) {
    res.status(400).json({
      error: 'Campos obrigatórios ausentes: flightId, passengerName, passengerEmail.',
    });
    return;
  }

  const f = flights.get(flightId);
  if (!f) { res.status(404).json({ error: 'Voo não encontrado.' }); return; }

  const now = new Date();
  f.status  = computeStatus(f, now);

  const notBookable: FlightStatus[] = ['Cancelado', 'Em voo', 'Aterrissado', 'Concluído'];
  if (notBookable.includes(f.status)) {
    res.status(409).json({ error: `Não é possível reservar um voo com status "${f.status}".` });
    return;
  }

  if (now > new Date(f.checkinClose)) {
    res.status(409).json({
      error: 'Prazo de compra encerrado. O check-in fecha 45 minutos antes da partida.',
    });
    return;
  }

  if (f.availableSeats <= 0) {
    res.status(409).json({ error: 'Não há assentos disponíveis neste voo.' });
    return;
  }

  f.availableSeats--;

  const booking: Booking = {
    id:                 `BKG-${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
    flightId,
    passengerName,
    passengerEmail,
    seatNumber:         generateSeatNumber(f.totalSeats),
    bookingTime:        now.toISOString(),
    checkinDone:        false,
    boardingPassIssued: false,
  };

  bookings.set(booking.id, booking);
  res.status(201).json(booking);
});

// ---------------------------------------------------------------------------
// POST /api/bookings/:id/checkin — check-in online
// Regras:
//   - Janela de check-in: 48 h → 45 min antes da partida
//   - Não pode fazer check-in duas vezes
// ---------------------------------------------------------------------------
app.post('/api/bookings/:id/checkin', (req, res) => {
  const b = bookings.get(req.params.id);
  if (!b) { res.status(404).json({ error: 'Reserva não encontrada.' }); return; }

  const f = flights.get(b.flightId);
  if (!f) { res.status(404).json({ error: 'Voo associado não encontrado.' }); return; }

  const now = new Date();

  if (now < new Date(f.checkinOpen)) {
    const hrsLeft = Math.round((new Date(f.checkinOpen).getTime() - now.getTime()) / 3_600_000);
    res.status(409).json({
      error: `Check-in ainda não abriu. Abre em aproximadamente ${hrsLeft} hora(s).`,
    });
    return;
  }

  if (now > new Date(f.checkinClose)) {
    res.status(409).json({ error: 'Prazo de check-in encerrado (fecha 45 min antes da partida).' });
    return;
  }

  if (b.checkinDone) {
    res.status(409).json({ error: 'Check-in já realizado para esta reserva.' });
    return;
  }

  b.checkinDone        = true;
  b.boardingPassIssued = true;

  res.json({
    message:     'Check-in realizado com sucesso.',
    booking:     b,
    boardingPass: {
      passenger:    b.passengerName,
      flight:       f.flightNumber,
      airline:      f.airline,
      origin:       f.originIATA,
      destination:  f.destinationIATA,
      departure:    f.estimatedDeparture,
      arrival:      f.estimatedArrival,
      seat:         b.seatNumber,
      terminal:     f.terminal,
      gate:         f.gate,
      boardingTime: f.boardingTime,
      aircraft:     f.aircraft,
      issuedAt:     now.toISOString(),
    },
  });
});

// ---------------------------------------------------------------------------
// DELETE /api/bookings/:id — cancelar reserva
// Regras:
//   - Não pode cancelar se o voo já está Em voo / Aterrissado / Concluído
//   - Não pode cancelar com menos de 2 h antes da partida
// ---------------------------------------------------------------------------
app.delete('/api/bookings/:id', (req, res) => {
  const b = bookings.get(req.params.id);
  if (!b) { res.status(404).json({ error: 'Reserva não encontrada.' }); return; }

  const f   = flights.get(b.flightId);
  const now = new Date();

  if (f) {
    f.status = computeStatus(f, now);

    const blocked: FlightStatus[] = ['Em voo', 'Aterrissado', 'Concluído'];
    if (blocked.includes(f.status)) {
      res.status(409).json({
        error: `Não é possível cancelar uma reserva para um voo "${f.status}".`,
      });
      return;
    }

    const minLeft = (new Date(f.estimatedDeparture).getTime() - now.getTime()) / 60_000;
    if (minLeft > 0 && minLeft < 120) {
      res.status(409).json({
        error: 'Cancelamento não permitido com menos de 2 horas antes da partida.',
      });
      return;
    }

    f.availableSeats++; // devolve o assento
  }

  bookings.delete(b.id);
  res.json({ message: 'Reserva cancelada com sucesso.', bookingId: b.id });
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🛫  AeroMock API  →  http://localhost:${PORT}\n`);
  console.log('  GET    /api/status');
  console.log('  GET    /api/flights              ?origin ?destination ?date ?status ?routeType ?available');
  console.log('  GET    /api/flights/live/board   painel tempo real');
  console.log('  GET    /api/flights/:id');
  console.log('  GET    /api/bookings');
  console.log('  GET    /api/bookings/:id');
  console.log('  POST   /api/bookings             { flightId, passengerName, passengerEmail }');
  console.log('  POST   /api/bookings/:id/checkin');
  console.log('  DELETE /api/bookings/:id\n');
});
