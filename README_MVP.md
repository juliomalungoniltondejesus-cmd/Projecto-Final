# Projeto MVP - Simulador de Voos Angola

## Visão Geral
Este é um simulador de voos focado em rotas entre Angola e destinos internacionais. O objetivo do **MVP** (Minimum Viable Product) é proporcionar a estudantes do ensino médio um projeto completo que combina **backend em Node.js/TypeScript**, geração de dados mock, e uma API REST simples que pode ser consumida por um frontend básico.

## Funcionalidades Principais (MVP)
- **Geração automática de voos** (200 voos mock) com horários, duração e preço.
- **Consultas de voos** com filtros por origem, destino e data.
- **Detalhes de voo** (informações completas, status em tempo real).
- **Criação de reservas** (booking) com decremento de assentos disponíveis.
- **Listagem e cancelamento de reservas**.
- **Status de saúde** da aplicação (`GET /api/status`).

## Tecnologias Utilizadas
- **Node.js** com **Express** – servidor HTTP.
- **TypeScript** – tipagem estática.
- **Vite** – integração opcional para servir um frontend SPA (modo desenvolvimento).
- **Cors** – habilita requisições de outros domínios.
- **In‑memory storage** – data está na memória (ideal para MVP, sem banco de dados).

## Estrutura do Projeto
```
Projecto-Final/
├─ src/                 # (vazio, preparado para futuro frontend)
├─ backend/ (na raiz)   # arquivos TypeScript do servidor
│   ├─ server.ts        # ponto de entrada do backend
│   ├─ tsconfig.json    # configuração do TypeScript
│   └─ package.json     # dependências e scripts
├─ index.html           # página estática mínima (placeholder)
├─ README_MVP.md        # este documento
└─ ...
```

## Como Executar (Passo‑a‑Passo)
1. **Pré‑requisitos**
   - Node.js (v18 ou superior) e npm.
2. **Instalar dependências**
   ```bash
   npm install
   ```
3. **Compilar (TypeScript → JavaScript)**
   ```bash
   npx tsc
   ```
4. **Iniciar o servidor**
   ```bash
   npm run dev   # ou: node dist/server.js se já compilou
   ```
   O servidor ficará escutando em `http://localhost:3000`.
5. **Teste rápido com cURL / Postman**
   ```bash
   # Listar voos
   curl http://localhost:3000/api/flights

   # Consultar um voo específico (ex.: FL-1000)
   curl http://localhost:3000/api/flights/FL-1000

   # Criar reserva
   curl -X POST http://localhost:3000/api/bookings \
        -H "Content-Type: application/json" \
        -d '{"flightId":"FL-1000","passengerName":"Ana","passengerEmail":"ana@example.com"}'
   ```

## Pontos de Melhoria para a Versão Escolar
- **Persistência**: substituir o armazenamento em memória por SQLite ou JSON file para que os dados sobrevivam a reinícios.
- **Frontend**: criar uma UI simples com HTML/CSS/Vanilla JS ou React (Vite) que consuma a API.
- **Validação**: usar `zod` ou `class-validator` para validar entradas de API.
- **Testes**: adicionar testes unitários com Jest para as funções de geração de voos e rotas.
- **Documentação**: gerar um OpenAPI (Swagger) para facilitar o consumo da API.
- **Deploy**: usar serviços gratuitos como Render, Railway ou Vercel (com `npm run build`).

## Licença
Este projeto está sob a licença MIT – sinta‑se livre para adaptar e expandir.

---
*Desenvolvido como material de apoio para estudantes do ensino médio que desejam praticar desenvolvimento full‑stack.*
