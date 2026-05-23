# AeroMock API — Backend Realista

REST API simulador de voos Angola com ciclo de vida em tempo real.

## Instalação & execução

```bash
npm install
npm run dev      # desenvolvimento (hot-reload)
npm start        # produção
PORT=8080 npm start  # porta customizada
```

---

## Lógica de tempo real

### Duração dos voos
Calculada pela fórmula de Haversine entre os aeroportos reais + velocidade de cruzeiro de 850 km/h + 45 min de overhead (táxi, subida, descida).

| Rota exemplo        | Distância | Duração |
|---------------------|-----------|---------|
| LAD → SDD (doméstico) | ~620 km | ~89 min |
| LAD → LIS           | ~6.200 km | ~483 min (~8 h) |
| LAD → JFK           | ~9.700 km | ~733 min (~12 h) |
| LAD → DXB           | ~7.200 km | ~552 min (~9 h) |

### Horários
Todos os voos partem dentro da janela operacional **05:00–23:30 hora de Angola (UTC+1)**. Nenhum voo às 3h da manhã.

### Ciclo de vida do status

```
Programado  ──(48 h antes)──▶  Check-in  ──(60 min antes)──▶  Embarque
                                                                    │
                                                              (horário de partida)
                                                                    ▼
                                                                Em voo
                                                                    │
                                                              (horário de chegada)
                                                                    ▼
                                                              Aterrissado
                                                                    │
                                                              (+ 2 h)
                                                                    ▼
                                                               Concluído
```

Voos com `delayMinutes > 0` entram no status **Atrasado** durante a janela de check-in.

### Check-in
- **Abre:** 48 h antes da partida programada
- **Fecha:** 45 min antes da partida

### Cancelamento de reserva
- Não permitido com menos de **2 horas** antes da partida
- Não permitido se o voo já está **Em voo**, **Aterrissado** ou **Concluído**

### Preço dinâmico (yield management)

| Dias até a partida | Multiplicador |
|--------------------|---------------|
| > 30 dias          | 0.85× (promo) |
| 14–30 dias         | 1.00×         |
| 7–14 dias          | 1.15×         |
| 3–7 dias           | 1.35×         |
| 1–3 dias           | 1.60×         |
| < 24 h             | 2.00×         |

### Assentos
Gerados com fração vendida proporcional à proximidade da partida. A cada 30 s o sistema simula vendas orgânicas nos voos em Check-in/Embarque.

### Geração contínua
O servidor mantém sempre **~60 dias** de voos futuros. A cada 30 s (tick) verifica se o horizonte está aberto e gera novos voos se necessário. Voos concluídos há mais de 6 h são removidos da memória.

---

## Endpoints

### `GET /api/status`
Health check + resumo em tempo real.

```json
{
  "serverTime": "2025-04-20T14:00:00.000Z",
  "uptime": 3600,
  "totalFlights": 412,
  "totalGenerated": 450,
  "totalBookings": 3,
  "flightsByStatus": { "Programado": 380, "Check-in": 12, "Em voo": 8, ... }
}
```

---

### `GET /api/flights`
Lista de voos. Todos os filtros são opcionais.

| Parâmetro      | Tipo    | Exemplo               |
|----------------|---------|-----------------------|
| `origin`       | string  | `LAD`, `Luanda`       |
| `destination`  | string  | `LIS`, `Lisboa`       |
| `date`         | string  | `2025-04-22`          |
| `status`       | string  | `Check-in`, `Em voo`  |
| `routeType`    | string  | `doméstico`           |
| `available`    | boolean | `true`                |

---

### `GET /api/flights/live/board`
Painel de voos ativos (Check-in, Embarque, Em voo, Atrasado, Aterrissado). Ideal para monitor de aeroporto.

---

### `GET /api/flights/:id`
Detalhe completo de um voo com preço e status recalculados em tempo real.

---

### `GET /api/bookings`
Lista todas as reservas.

---

### `GET /api/bookings/:id`
Detalhe de uma reserva.

---

### `POST /api/bookings`
Cria reserva. Valida janela de compra, disponibilidade e status do voo.

**Body:**
```json
{
  "flightId": "FL-1042",
  "passengerName": "Agostinho Neto",
  "passengerEmail": "contato@angola.ao"
}
```

**Resposta 201:**
```json
{
  "id": "BKG-A3F7Z2K",
  "flightId": "FL-1042",
  "passengerName": "Agostinho Neto",
  "passengerEmail": "contato@angola.ao",
  "seatNumber": "14C",
  "bookingTime": "2025-04-20T14:00:00.000Z",
  "checkinDone": false,
  "boardingPassIssued": false
}
```

---

### `POST /api/bookings/:id/checkin`
Realiza check-in online. Retorna o cartão de embarque completo.

**Resposta 200:**
```json
{
  "message": "Check-in realizado com sucesso.",
  "booking": { ... },
  "boardingPass": {
    "passenger": "Agostinho Neto",
    "flight": "DT4421",
    "origin": "LAD",
    "destination": "LIS",
    "departure": "2025-04-21T06:30:00.000Z",
    "seat": "14C",
    "terminal": "T1",
    "gate": "1A14",
    "boardingTime": "2025-04-21T05:30:00.000Z",
    "issuedAt": "2025-04-20T14:00:00.000Z"
  }
}
```

---

### `DELETE /api/bookings/:id`
Cancela reserva e devolve o assento ao voo.
# Projecto-Final
# Projecto-Final
# Projecto-Final
