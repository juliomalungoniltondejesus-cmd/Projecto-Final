import React, { useEffect, useState } from 'react';
import { Plane, Search, Calendar, MapPin, CreditCard, TicketX, CheckCircle2, AlertCircle, Code, Globe2 } from 'lucide-react';
import type { Flight, Booking } from '../server'; // We can just duplicate types here to avoid direct import issues, actually let's just duplicate types locally to be safe.

// Local Types
interface FlightData {
  id: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  status: 'Programado' | 'Atrasado' | 'Cancelado' | 'Em voo' | 'Aterrissado';
  availableSeats: number;
  totalSeats: number;
  price: number;
}

interface BookingData {
  id: string;
  flightId: string;
  passengerName: string;
  passengerEmail: string;
  bookingTime: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'search' | 'bookings' | 'api'>('search');
  const [flights, setFlights] = useState<FlightData[]>([]);
  const [bookings, setBookings] = useState<BookingData[]>([]);
  
  // Geolocation and Context State
  const [locationStatus, setLocationStatus] = useState<'pending' | 'granted' | 'denied' | 'error'>('pending');
  const [userContext, setUserContext] = useState({
    country: 'Localização Indefinida',
    currencyCode: 'USD',
    currencySymbol: '$',
    exchangeRate: 1, // Base USD
  });
  
  // Search state
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  
  // Booking state
  const [selectedFlight, setSelectedFlight] = useState<FlightData | null>(null);
  const [passengerName, setPassengerName] = useState('');
  const [passengerEmail, setPassengerEmail] = useState('');
  const [message, setMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);

  const fetchFlights = async () => {
    try {
      const params = new URLSearchParams();
      if (origin) params.append('origin', origin);
      if (destination) params.append('destination', destination);
      
      const res = await fetch(`/api/flights?${params.toString()}`);
      const data = await res.json();
      setFlights(data);
    } catch (error) {
      console.error('Error fetching flights', error);
    }
  };

  const fetchBookings = async () => {
    try {
      const res = await fetch('/api/bookings');
      const data = await res.json();
      setBookings(data);
    } catch (error) {
      console.error('Error fetching bookings', error);
    }
  };

  useEffect(() => {
    fetchFlights();
    fetchBookings();
    
    // Geolocation for Contextual Policies and Currency
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          // Approximate bounding box for Angola: Lat -4 to -18, Lng 11 to 24.
          const isAngola = latitude <= -4 && latitude >= -18 && longitude >= 11 && longitude <= 24;
          
          if (isAngola) {
            setUserContext({ country: 'Angola', currencyCode: 'AOA', currencySymbol: 'Kz', exchangeRate: 852.50 });
          } else {
            setUserContext({ country: 'Internacional', currencyCode: 'USD', currencySymbol: '$', exchangeRate: 1 });
          }
          setLocationStatus('granted');
        },
        (error) => {
          console.warn('Geolocation error:', error);
          setLocationStatus('denied');
          // Default fallback
          setUserContext({ country: 'Exterior (Padrão)', currencyCode: 'USD', currencySymbol: '$', exchangeRate: 1 });
        }
      );
    } else {
      setLocationStatus('error');
    }
  }, []);

  const formatPrice = (usdPrice: number) => {
    const converted = usdPrice * userContext.exchangeRate;
    return `${userContext.currencySymbol} ${converted.toLocaleString('pt-AO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFlight) return;

    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          flightId: selectedFlight.id,
          passengerName,
          passengerEmail
        })
      });

      const data = await res.json();

      if (res.ok) {
        setMessage({ type: 'success', text: `Sucesso! Reserva confirmada: ${data.id}` });
        setSelectedFlight(null);
        setPassengerName('');
        setPassengerEmail('');
        fetchFlights(); // Refresh seats count
        fetchBookings(); // Refresh bookings
      } else {
        setMessage({ type: 'error', text: data.error || 'Erro ao realizar reserva.' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Falha na comunicação com a API.' });
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (!confirm('Deseja realmente cancelar esta reserva?')) return;

    try {
      const res = await fetch(`/api/bookings/${bookingId}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      
      if (res.ok) {
        setMessage({ type: 'success', text: data.message });
        fetchBookings();
        fetchFlights();
      } else {
        setMessage({ type: 'error', text: data.error || 'Erro ao cancelar.' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Falha na comunicação com a API.' });
    }
  };

  const formatDate = (isoStr: string) => {
    return new Date(isoStr).toLocaleString('pt-BR', {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#050505] to-[#0f0f12] text-[#f8fafc] font-sans flex flex-col">
      {/* HEADER */}
      <header className="h-auto border-b border-white/5 px-4 md:px-8 py-4 flex flex-col md:flex-row items-center justify-between bg-[#0a0a0c] gap-4">
        <div className="flex items-center gap-3">
          <Plane className="w-8 h-8 text-indigo-400" />
          <h1 className="text-2xl font-serif italic tracking-tight text-indigo-400">AeroMock API</h1>
        </div>
        {/* CONTEXT INDICATOR */}
        <div className="flex items-center gap-2 bg-white/5 px-4 py-2 rounded-full border border-white/10 font-mono text-[10px] text-white/60 uppercase tracking-widest">
          <Globe2 className={`w-4 h-4 ${locationStatus === 'granted' ? 'text-green-400' : 'text-indigo-400'}`} />
          {locationStatus === 'pending' ? 'Detectando Localização...' : `${userContext.country} | Moeda: ${userContext.currencyCode}`}
        </div>

        

        <div className="flex flex-wrap gap-2 md:gap-3 justify-center">
          <button 
            onClick={() => { setActiveTab('search'); setMessage(null); }}
            className={`px-3 md:px-4 py-2 rounded text-[10px] md:text-xs uppercase tracking-widest transition-colors ${activeTab === 'search' ? 'bg-indigo-600 font-semibold shadow-lg shadow-indigo-600/20 text-white' : 'border border-white/10 hover:bg-white/5 text-white/60'}`}
          >
            Buscar Voos
          </button>
          <button 
            onClick={() => { setActiveTab('bookings'); setMessage(null); }}
            className={`px-3 md:px-4 py-2 rounded text-[10px] md:text-xs uppercase tracking-widest transition-colors ${activeTab === 'bookings' ? 'bg-indigo-600 font-semibold shadow-lg shadow-indigo-600/20 text-white' : 'border border-white/10 hover:bg-white/5 text-white/60'}`}
          >
           
            Reservas ({bookings.length})
          </button>
          <button 
            onClick={() => { setActiveTab('api'); setMessage(null); }}
            className={`px-3 md:px-4 py-2 rounded text-[10px] md:text-xs uppercase tracking-widest flex items-center gap-2 transition-colors ${activeTab === 'api' ? 'bg-indigo-600 font-semibold shadow-lg shadow-indigo-600/20 text-white' : 'border border-white/10 hover:bg-white/5 text-white/60'}`}
          >



            <Code className="w-3 h-3 md:w-4 md:h-4" />
            <span className="hidden md:inline">API</span>
          </button>

                               <button
        onClick={() => window.location.href = "/projeto final do estagio/log.html"}
        className="px-3 md:px-4 py-2 rounded text-[10px] md:text-xs uppercase tracking-widest transition-colors border border-white/10 hover:bg-white/5 text-white/60"
      >
         Login
      </button>

        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 w-full flex-1">
        
        {message && (
          <div className={`mb-6 p-4 rounded-xl flex items-center gap-3 border shadow-lg ${message.type === 'success' ? 'bg-green-500/10 border-green-500/20 text-green-400' : 'bg-red-500/10 border-red-500/20 text-red-400'}`}>
            {message.type === 'success' ? <CheckCircle2 className="w-5 h-5 flex-shrink-0" /> : <AlertCircle className="w-5 h-5 flex-shrink-0" />}
            <span className="font-mono text-sm tracking-wide">{message.text}</span>
          </div>
        )}

        {/* TAB: SEARCH FLIGHTS */}
        {activeTab === 'search' && (
          <div className="space-y-6">
            
            {/* SEARCH FORM */}
            <div className="bg-white/[0.02] border border-white/5 rounded-2xl shadow-2xl p-6 flex flex-col md:flex-row gap-4 items-end">
              <div className="flex-1 w-full">
                <label className="block text-[10px] uppercase tracking-widest text-indigo-400 mb-1">Origem</label>
                <div className="relative">
                  <MapPin className="w-5 h-5 absolute left-3 top-2.5 text-white/20" />
                  <input 
                    type="text" 
                    placeholder="Ex: GRU" 
                    value={origin}
                    onChange={e => setOrigin(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-white/[0.01] border border-white/10 rounded-lg focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none text-[#f8fafc] placeholder:text-white/20 transition-all font-mono text-sm"
                  />
                </div>
              </div>
              <div className="flex-1 w-full">
                <label className="block text-[10px] uppercase tracking-widest text-indigo-400 mb-1">Destino</label>
                <div className="relative">
                  <MapPin className="w-5 h-5 absolute left-3 top-2.5 text-white/20" />
                  <input 
                    type="text" 
                    placeholder="Ex: JFK" 
                    value={destination}
                    onChange={e => setDestination(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-white/[0.01] border border-white/10 rounded-lg focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none text-[#f8fafc] placeholder:text-white/20 transition-all font-mono text-sm"
                  />
                </div>
              </div>
              <button 
                onClick={fetchFlights}
                className="w-full md:w-auto h-[42px] bg-indigo-600 rounded-lg text-xs font-semibold uppercase tracking-widest hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-600/20 px-6 py-2.5 flex items-center justify-center gap-2"
              >
                <Search className="w-4 h-4" />
                Filtrar
              </button>
            </div>

            {/* FLIGHT LIST */}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {flights.map(flight => (
                <div key={flight.id} className="bg-white/[0.03] border border-white/5 rounded-xl overflow-hidden flex flex-col transition-transform hover:-translate-y-1 shadow-2xl">
                  <div className="px-5 py-3 border-b border-white/5 bg-white/[0.01] flex justify-between items-center">
                    <span className="font-mono text-xs text-indigo-300 flex items-center gap-2">
                      <Plane className="w-4 h-4" />
                      {flight.flightNumber}
                    </span>
                    <span className={`text-[10px] px-2 py-1 rounded-full uppercase tracking-widest border ${
                      flight.status === 'Programado' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                      flight.status === 'Cancelado' ? 'bg-red-500/10 text-red-500 border-red-500/20' : 
                      flight.status === 'Atrasado' ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20' : 
                      'bg-white/10 text-white/40 border-white/20'
                    }`}>
                      {flight.status}
                    </span>
                  </div>
                  
                  <div className="p-5 flex-1 flex flex-col gap-4">
                    <div className="flex justify-between items-center text-center">
                      <div>
                        <div className="text-2xl font-light text-[#f8fafc]">{flight.origin.substring(0,3)}</div>
                        <div className="text-[10px] uppercase tracking-widest text-white/40 mt-1">{formatDate(flight.departureTime)}</div>
                      </div>
                      <div className="flex-1 px-4 relative">
                        <div className="border-t border-dashed border-white/10 w-full absolute top-1/2 -mt-px left-0"></div>
                        <Plane className="w-5 h-5 text-white/20 mx-auto bg-black px-1 relative z-10" />
                      </div>
                      <div>
                        <div className="text-2xl font-light text-[#f8fafc]">{flight.destination.substring(0,3)}</div>
                        <div className="text-[10px] uppercase tracking-widest text-white/40 mt-1">{formatDate(flight.arrivalTime)}</div>
                      </div>
                    </div>
                    
                    <div className="flex justify-between items-end mt-2 pt-4 border-t border-white/5">
                      <div>
                        <div className="text-[10px] text-indigo-400 uppercase tracking-widest">Assentos</div>
                        <div className={`font-mono text-sm ${flight.availableSeats > 5 ? 'text-white/70' : 'text-red-400'}`}>
                          {flight.availableSeats} / {flight.totalSeats}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-indigo-400 uppercase tracking-widest">Preço</div>
                        <div className="text-xl font-light text-indigo-300">{formatPrice(flight.price)}</div>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-white/[0.01] border-t border-white/5">
                    <button 
                      disabled={flight.status === 'Cancelado' || flight.availableSeats === 0}
                      onClick={() => { setSelectedFlight(flight); setMessage(null); window.scrollTo({top: 0, behavior: 'smooth'}); }}
                      className="w-full text-indigo-400 hover:text-indigo-300 border border-indigo-500/20 hover:border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 disabled:border-white/5 disabled:text-white/20 disabled:bg-white/5 disabled:cursor-not-allowed py-2 rounded text-xs font-medium uppercase tracking-widest transition-colors shadow-none"
                    >
                      Reservar Passagem
                    </button>
                  </div>
                </div>
              ))}
              
              {flights.length === 0 && (
                <div className="col-span-full py-12 text-center text-white/40 uppercase tracking-widest text-xs">
                  Nenhum voo encontrado com os filtros selecionados.
                </div>
              )}
            </div>

          </div>
        )}

        {/* TAB: BOOKINGS */}
        {activeTab === 'bookings' && (
          <div className="space-y-6">
            
            {bookings.length === 0 ? (
              <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-12 text-center shadow-2xl">
                <TicketX className="w-16 h-16 text-white/20 mx-auto mb-4" />
                <h3 className="text-lg font-medium tracking-tight text-[#f8fafc] mb-2">Nenhuma reserva encontrada</h3>
                <p className="text-[10px] text-white/40 uppercase tracking-widest mb-6">Você ainda não comprou nenhuma passagem.</p>
                <button 
                  onClick={() => setActiveTab('search')}
                  className="px-6 py-2.5 bg-indigo-600 rounded text-xs font-semibold uppercase tracking-widest hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-600/20 text-white"
                >
                  Buscar Voos
                </button>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {bookings.map(booking => {
                  const flight = flights.find(f => f.id === booking.flightId);
                  return (
                    <div key={booking.id} className="bg-white/[0.03] border border-white/5 rounded-xl overflow-hidden shadow-2xl">
                      <div className="px-5 py-3 border-b border-white/5 bg-white/[0.01] flex justify-between items-center text-[#f8fafc]">
                        <span className="font-mono text-xs text-indigo-300 flex items-center gap-2">
                          <TicketX className="w-4 h-4 text-indigo-400" />
                          Reserva {booking.id}
                        </span>
                      </div>
                      
                      <div className="p-5 space-y-4">
                        <div>
                          <div className="text-[10px] text-indigo-400 uppercase tracking-widest mb-1">Passageiro</div>
                          <div className="text-sm font-light text-[#f8fafc]">{booking.passengerName}</div>
                          <div className="text-xs text-white/40 mt-0.5">{booking.passengerEmail}</div>
                        </div>
                        
                        <div className="border-t border-white/5 pt-4">
                          <div className="text-[10px] text-indigo-400 uppercase tracking-widest mb-1">Detalhes do Voo</div>
                          {flight ? (
                            <div>
                              <div className="font-mono text-xs text-indigo-300 mb-1">{flight.flightNumber}</div>
                              <div className="text-sm font-light text-[#f8fafc] flex justify-between">
                                <span>{flight.origin.substring(0,3)} <span className="text-white/20 mx-1">&rarr;</span> {flight.destination.substring(0,3)}</span>
                              </div>
                              <div className="text-[10px] uppercase tracking-widest text-white/40 mt-1 flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                {formatDate(flight.departureTime)}
                              </div>
                            </div>
                          ) : (
                            <div className="text-[10px] uppercase tracking-widest text-white/20">Detalhes do voo indisponíveis</div>
                          )}
                        </div>
                      </div>

                      <div className="p-4 bg-white/[0.01] border-t border-white/5">
                        <button 
                          onClick={() => handleCancelBooking(booking.id)}
                          className="w-full text-red-400 hover:text-red-300 border border-red-500/20 hover:border-red-500/40 bg-red-500/10 hover:bg-red-500/20 py-2 rounded text-xs font-medium uppercase tracking-widest transition-colors flex items-center justify-center gap-2"
                        >
                          <TicketX className="w-4 h-4" />
                          Cancelar Reserva
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: DEVELOPER API */}
        {activeTab === 'api' && (
          <div className="space-y-6">
            <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-6 md:p-8 shadow-2xl">
              <h2 className="text-2xl font-serif italic text-indigo-400 mb-2">AeroMock Developers API</h2>
              <p className="text-[10px] uppercase tracking-widest text-white/40 mb-8 border-b border-white/5 pb-4">
                URL Base: <span className="font-mono text-indigo-300 lowercase ml-2 bg-white/5 px-2 py-1 rounded">http://localhost:3000/api</span>
              </p>
              
              <div className="space-y-6">
                
                {/* GET /flights */}
                <div className="border border-white/10 rounded-xl overflow-hidden bg-white/[0.01]">
                  <div className="bg-white/[0.03] px-6 py-4 border-b border-white/5 flex flex-col md:flex-row md:items-center gap-4 text-[#f8fafc]">
                    <span className="bg-blue-500/20 text-blue-400 border border-blue-500/20 py-1.5 px-4 rounded text-xs font-bold uppercase tracking-widest text-center w-24">GET</span>
                    <span className="font-mono text-sm tracking-wide text-white/80">/flights</span>
                  </div>
                  <div className="p-6 text-sm text-white/60 space-y-4">
                    <p className="leading-relaxed">Retorna a lista completa de voos geo-referenciados para Angola. Suporta filtros opcionais via querystring.</p>
                    <div className="bg-[#050505] p-5 rounded-lg border border-white/5 font-mono text-xs text-white/40 leading-relaxed shadow-inner">
                      <span className="text-white/20 block mb-2">{`// Query Params:`}</span>
                      <span className="text-indigo-300">?origin</span>=string <span className="text-white/20 italic ml-2"># Filtra por aeroporto de origem (ex: LAD)</span><br/>
                      <span className="text-indigo-300">?destination</span>=string <span className="text-white/20 italic ml-2"># Filtra por aeroporto de destino (ex: LIS)</span><br/>
                      <span className="text-indigo-300">?date</span>=string <span className="text-white/20 italic ml-2"># Filtra por data exata (formato ISO/Local)</span>
                    </div>
                  </div>
                </div>

                {/* POST /bookings */}
                <div className="border border-white/10 rounded-xl overflow-hidden bg-white/[0.01]">
                  <div className="bg-white/[0.03] px-6 py-4 border-b border-white/5 flex flex-col md:flex-row md:items-center gap-4 text-[#f8fafc]">
                    <span className="bg-green-500/20 text-green-400 border border-green-500/20 py-1.5 px-4 rounded text-xs font-bold uppercase tracking-widest text-center w-24">POST</span>
                    <span className="font-mono text-sm tracking-wide text-white/80">/bookings</span>
                  </div>
                  <div className="p-6 text-sm text-white/60 space-y-4">
                    <p className="leading-relaxed">Registra uma nova reserva em nome do passageiro e consome 1 assento disponível no voo correspondente.</p>
                    <div className="bg-[#050505] p-5 rounded-lg border border-white/5 font-mono text-xs text-indigo-300 leading-relaxed shadow-inner">
                      <span className="text-white/20 block mb-2">{`// JSON Body:`}</span>
{`{
  "flightId": "FL-1000",
  "passengerName": "Agostinho Neto",
  "passengerEmail": "contato@angola.ao"
}`}
                    </div>
                  </div>
                </div>

                {/* DELETE /bookings/:id */}
                <div className="border border-white/10 rounded-xl overflow-hidden bg-white/[0.01]">
                  <div className="bg-white/[0.03] px-6 py-4 border-b border-white/5 flex flex-col md:flex-row md:items-center gap-4 text-[#f8fafc]">
                    <span className="bg-red-500/20 text-red-400 border border-red-500/20 py-1.5 px-4 rounded text-xs font-bold uppercase tracking-widest text-center w-24">DELETE</span>
                    <span className="font-mono text-sm tracking-wide text-white/80">/bookings/:id</span>
                  </div>
                  <div className="p-6 text-sm text-white/60">
                    <p className="leading-relaxed">Cancela permanentemente uma reserva e retorna o assento imediatamente ao voo correspondente.</p>
                  </div>
                </div>

              </div>
            </div>
          </div>
        )}

      </main>

      {/* BOOKING MODAL */}
      {selectedFlight && (
        <div className="fixed inset-0 bg-[#050505]/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#0f0f12] border border-white/10 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-6 py-4 border-b border-white/5 flex justify-between items-center bg-white/[0.02]">
              <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-white/60 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-indigo-400" />
                Comprar Passagem
              </h3>
              <button 
                onClick={() => setSelectedFlight(null)}
                className="text-white/40 hover:text-[#f8fafc] transition-colors"
              >
                ✕
              </button>
            </div>
            
            <form onSubmit={handleBook} className="p-6 space-y-5">
              <div className="bg-white/[0.03] p-4 rounded-xl border border-white/5 mb-2">
                <div className="font-light text-[#f8fafc]">{selectedFlight.origin} <span className="text-white/20 mx-1">&rarr;</span> {selectedFlight.destination}</div>
                <div className="text-[10px] uppercase tracking-widest text-white/40 mt-1">Voo <span className="font-mono text-indigo-300">{selectedFlight.flightNumber}</span> • {formatDate(selectedFlight.departureTime)}</div>
                <div className="text-indigo-400 font-light mt-4 text-right text-lg">{formatPrice(selectedFlight.price)}</div>
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-widest text-indigo-400 mb-1">Nome Completo</label>
                <input 
                  required
                  type="text" 
                  value={passengerName}
                  onChange={e => setPassengerName(e.target.value)}
                  className="w-full px-4 py-2 border border-white/10 rounded-lg bg-white/[0.01] text-[#f8fafc] focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none placeholder:text-white/20 transition-all font-mono text-sm"
                />
              </div>
              
              <div>
                <label className="block text-[10px] uppercase tracking-widest text-indigo-400 mb-1">E-mail</label>
                <input 
                  required
                  type="email" 
                  value={passengerEmail}
                  onChange={e => setPassengerEmail(e.target.value)}
                  className="w-full px-4 py-2 border border-white/10 rounded-lg bg-white/[0.01] text-[#f8fafc] focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none placeholder:text-white/20 transition-all font-mono text-sm"
                />
              </div>

              <div className="pt-4 flex gap-3">
                <button 
                  type="button"
                  onClick={() => setSelectedFlight(null)}
                  className="flex-1 px-4 py-2.5 border border-white/10 rounded-lg text-xs uppercase tracking-widest hover:bg-white/5 transition-colors text-white/60 flex justify-center"
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  className="flex-1 px-4 py-2.5 bg-indigo-600 rounded-lg text-xs font-semibold uppercase tracking-widest hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-600/20 text-[#f8fafc] flex justify-center"
                >
                  Confirmar Compra
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
