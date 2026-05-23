import { describe, it, expect, beforeAll } from 'vitest';

const API_URL = process.env.API_URL || 'http://localhost:3000';

describe('API Endpoints', () => {
  describe('GET /api/status', () => {
    it('returns health check with serverTime', async () => {
      const res = await fetch(`${API_URL}/api/status`);
      const body = await res.json() as any;
      expect(res.ok).toBe(true);
      expect(body).toHaveProperty('serverTime');
      expect(body).toHaveProperty('uptime');
      expect(body).toHaveProperty('totalFlights');
    });
  });

  describe('GET /api/flights', () => {
    it('returns list of flights', async () => {
      const res = await fetch(`${API_URL}/api/flights`);
      const body = await res.json() as any;
      expect(res.ok).toBe(true);
      expect(body).toHaveProperty('flights');
      expect(Array.isArray(body.flights)).toBe(true);
    });

    it('filters flights by origin', async () => {
      const res = await fetch(`${API_URL}/api/flights?origin=LAD`);
      const body = await res.json() as any;
      expect(res.ok).toBe(true);
      for (const f of body.flights) {
        expect(f.originIATA).toBe('LAD');
      }
    });

    it('filters flights by destination', async () => {
      const res = await fetch(`${API_URL}/api/flights?destination=LIS`);
      const body = await res.json() as any;
      expect(res.ok).toBe(true);
      for (const f of body.flights) {
        expect(f.destinationIATA).toBe('LIS');
      }
    });

    it('filters flights by routeType', async () => {
      const res = await fetch(`${API_URL}/api/flights?routeType=internacional`);
      const body = await res.json() as any;
      expect(res.ok).toBe(true);
      for (const f of body.flights) {
        expect(f.routeType).toBe('internacional');
      }
    });

    it('filters flights with available seats', async () => {
      const res = await fetch(`${API_URL}/api/flights?available=true`);
      const body = await res.json() as any;
      expect(res.ok).toBe(true);
      for (const f of body.flights) {
        expect(f.availableSeats).toBeGreaterThan(0);
      }
    });
  });

  describe('GET /api/flights/live/board', () => {
    it('returns active flights', async () => {
      const res = await fetch(`${API_URL}/api/flights/live/board`);
      const body = await res.json() as any;
      expect(res.ok).toBe(true);
      expect(body).toHaveProperty('flights');
    });
  });

  describe('GET /api/flights/:id', () => {
    it('returns 404 for non-existent flight', async () => {
      const res = await fetch(`${API_URL}/api/flights/FL-999999`);
      expect(res.status).toBe(404);
    });

    it('returns flight details for valid id', async () => {
      const listRes = await fetch(`${API_URL}/api/flights`);
      const listBody = await listRes.json() as any;
      expect(listBody.flights.length).toBeGreaterThan(0);
      const flightId = listBody.flights[0].id;
      const res = await fetch(`${API_URL}/api/flights/${flightId}`);
      const body = await res.json() as any;
      expect(res.ok).toBe(true);
      expect(body).toHaveProperty('id', flightId);
    });
  });

  describe('GET /api/bookings', () => {
    it('returns array of bookings', async () => {
      const res = await fetch(`${API_URL}/api/bookings`);
      const body = await res.json() as any;
      expect(res.ok).toBe(true);
      expect(Array.isArray(body)).toBe(true);
    });
  });

  describe('POST /api/bookings', () => {
    it('returns 400 for missing fields', async () => {
      const res = await fetch(`${API_URL}/api/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ flightId: 'FL-1001' }),
      });
      expect(res.status).toBe(400);
    });

    it('returns 404 for non-existent flight', async () => {
      const res = await fetch(`${API_URL}/api/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ flightId: 'FL-999999', passengerName: 'John Doe', passengerEmail: 'john@example.com' }),
      });
      expect(res.status).toBe(404);
    });

    it('creates booking for valid flight', async () => {
      const listRes = await fetch(`${API_URL}/api/flights`);
      const listBody = await listRes.json() as any;
      const flight = listBody.flights.find((f: any) => 
        f.availableSeats > 0 && ['Programado', 'Check-in'].includes(f.status)
      );
      
      expect(flight).toBeDefined();
      
      const res = await fetch(`${API_URL}/api/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          flightId: flight.id, 
          passengerName: 'Test Passenger', 
          passengerEmail: 'test@example.com' 
        }),
      });
      
      expect(res.status).toBe(201);
      const body = await res.json() as any;
      expect(body).toHaveProperty('id');
      expect(body.flightId).toBe(flight.id);
      expect(body.passengerName).toBe('Test Passenger');
    });
  });

  describe('POST /api/bookings/:id/checkin', () => {
    it('returns 404 for non-existent booking', async () => {
      const res = await fetch(`${API_URL}/api/bookings/BKG-INVALID/checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /api/bookings/:id', () => {
    it('returns 404 for non-existent booking', async () => {
      const res = await fetch(`${API_URL}/api/bookings/BKG-INVALID`, {
        method: 'DELETE',
      });
      expect(res.status).toBe(404);
    });
  });
});