import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import cors from 'cors';

// --- TYPES ---
export interface Flight {
  id: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureTime: string; // ISO string
  arrivalTime: string; // ISO string
  status: 'Programado' | 'Atrasado' | 'Cancelado' | 'Em voo' | 'Aterrissado';
  availableSeats: number;
  totalSeats: number;
  price: number;
}

export interface Booking {
  id: string;
  flightId: string;
  passengerName: string;
  passengerEmail: string;
  bookingTime: string;
}

// --- IN-MEMORY DB ---
const flights: Flight[] = [];
const bookings: Booking[] = [];

// --- GENERATOR ---
const ANGOLAN_CITIES = ['LAD (Luanda)', 'SDD (Lubango)', 'CAB (Cabinda)', 'CBT (Catumbela)', 'VHC (Saurimo)', 'BUG (Benguela)'];
const WORLD_CITIES = ['LIS (Lisbon)', 'DXB (Dubai)', 'GRU (São Paulo)', 'JFK (New York)', 'LHR (London)', 'CDG (Paris)', 'FRA (Frankfurt)', 'JNB (Johannesburg)', 'CPT (Cape Town)'];
const STATUSES: Flight['status'][] = ['Programado', 'Programado', 'Programado', 'Atrasado', 'Cancelado'];

function generateFlights() {
  const now = new Date();
  
  // Generate 200 mock flights
  for (let i = 0; i < 200; i++) {
    let origin: string;
    let destination: string;

    const routeType = Math.random();
    if (routeType < 0.45) {
      // 45% chance: Angola -> World
      origin = ANGOLAN_CITIES[Math.floor(Math.random() * ANGOLAN_CITIES.length)];
      destination = WORLD_CITIES[Math.floor(Math.random() * WORLD_CITIES.length)];
    } else if (routeType < 0.90) {
      // 45% chance: World -> Angola
      origin = WORLD_CITIES[Math.floor(Math.random() * WORLD_CITIES.length)];
      destination = ANGOLAN_CITIES[Math.floor(Math.random() * ANGOLAN_CITIES.length)];
    } else {
      // 10% chance: Domestic Angola -> Angola
      origin = ANGOLAN_CITIES[Math.floor(Math.random() * ANGOLAN_CITIES.length)];
      destination = origin;
      while (destination === origin) {
        destination = ANGOLAN_CITIES[Math.floor(Math.random() * ANGOLAN_CITIES.length)];
      }
    }

    // Spread flights roughly across the next 30 days
    const departureOffsetHrs = Math.floor(Math.random() * (30 * 24)); 
    const durationHrs = 1 + Math.random() * 14; 
    
    const depTime = new Date(now.getTime() + departureOffsetHrs * 3600 * 1000);
    const arrTime = new Date(depTime.getTime() + durationHrs * 3600 * 1000);

    const totalSeats = [150, 180, 220, 300][Math.floor(Math.random() * 4)];
    const availableSeats = Math.floor(Math.random() * totalSeats);
    const price = Math.floor(200 + Math.random() * 1500); // Base USD price

    flights.push({
      id: `FL-${1000 + i}`,
      flightNumber: `AE${Math.floor(1000 + Math.random() * 9000)}`,
      origin,
      destination,
      departureTime: depTime.toISOString(),
      arrivalTime: arrTime.toISOString(),
      status: STATUSES[Math.floor(Math.random() * STATUSES.length)],
      availableSeats,
      totalSeats,
      price
    });
  }

  // Sort by departure time
  flights.sort((a, b) => new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime());
}

generateFlights();

// --- SERVER ---
async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  // --- API ROUTES ---
  
  // Get all flights (with optional filtering)
  app.get('/api/flights', (req, res) => {
    const { origin, destination, date } = req.query;
    let result = flights;

    if (origin) {
      result = result.filter(f => f.origin.toLowerCase().includes((origin as string).toLowerCase()));
    }
    if (destination) {
      result = result.filter(f => f.destination.toLowerCase().includes((destination as string).toLowerCase()));
    }
    if (date) {
      const searchDate = new Date(date as string).toDateString();
      result = result.filter(f => new Date(f.departureTime).toDateString() === searchDate);
    }

    res.json(result);
  });

  // Get a single flight
  app.get('/api/flights/:id', (req, res) => {
    const flight = flights.find(f => f.id === req.params.id);
    if (!flight) {
      res.status(404).json({ error: 'Voo não encontrado' });
      return;
    }
    res.json(flight);
  });

  // Create a booking
  app.post('/api/bookings', (req, res) => {
    const { flightId, passengerName, passengerEmail } = req.body;
    
    if (!flightId || !passengerName || !passengerEmail) {
      res.status(400).json({ error: 'Existem campos obrigatórios ausentes: flightId, passengerName, passengerEmail.' });
      return;
    }

    const flight = flights.find(f => f.id === flightId);
    if (!flight) {
      res.status(404).json({ error: 'Voo não encontrado.' });
      return;
    }

    if (flight.availableSeats <= 0) {
      res.status(400).json({ error: 'Não há assentos disponíveis neste voo.' });
      return;
    }

    flight.availableSeats--;

    const newBooking: Booking = {
      id: `BKG-${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
      flightId,
      passengerName,
      passengerEmail,
      bookingTime: new Date().toISOString()
    };

    bookings.push(newBooking);
    res.status(201).json(newBooking);
  });

  // List all bookings
  app.get('/api/bookings', (req, res) => {
    res.json(bookings);
  });

  // Cancel a booking
  app.delete('/api/bookings/:id', (req, res) => {
    const bookingIndex = bookings.findIndex(b => b.id === req.params.id);
    if (bookingIndex === -1) {
      res.status(404).json({ error: 'Reserva não encontrada.' });
      return;
    }

    const booking = bookings[bookingIndex];
    const flight = flights.find(f => f.id === booking.flightId);
    
    // Restore the available seat
    if (flight) {
      flight.availableSeats++;
    }

    bookings.splice(bookingIndex, 1);
    res.json({ message: 'Reserva cancelada com sucesso', bookingId: booking.id });
  });

  // --- VITE MIDDLEWARE ---
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
