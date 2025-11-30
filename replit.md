# Uptime Monitoring & Status Page Application

## Overview

This is an enterprise-grade uptime monitoring and status page application featuring real-time updates, advanced analytics, proactive alerting, shareable widgets, collaboration features, and deep service insights. The application provides both a public-facing status page for transparency and an internal dashboard for managing services and incidents. It uses automated ping checks to monitor endpoints and maintains historical data for uptime calculations.

The design follows Linear's productivity-focused patterns combined with Vercel's transparent status page approach, emphasizing clarity, data density, and trust through transparency.

## Completed Features

### Phase 1: Real-Time Foundation
- WebSocket server with real-time event broadcasting
- Live status indicators and connection status
- Streaming charts for response time visualization
- Event types: monitor:status, monitor:ping, incident:created/updated/resolved, incident:comment, maintenance:created

### Phase 2: Advanced Analytics
- SLA tracking with configurable thresholds
- Uptime trends with historical data
- Response time percentiles (p95, p99)
- Downloadable JSON reports
- Performance distribution charts

### Phase 3: Proactive Monitoring
- Maintenance windows with affected service selection
- Incident templates for quick response
- Webhook integrations for external notifications
- Status page customization settings

### Phase 4: Shareable Widgets
- SVG status badges for embedding
- RSS feeds for incident updates
- Public API endpoints for external integrations
- Subscriber management for notifications

### Phase 5: Collaboration
- Incident comments with @mentions support
- Real-time comment updates via WebSocket
- Team member attribution and timestamps
- Mention highlighting and badge display

### Phase 6: Deep Insights
- Service dependency mapping and visualization
- Cascade impact analysis for outages
- Dependency type categorization (requires, uses, optional)
- Interactive dependency management

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework:** React with TypeScript via Vite
- **Routing:** Wouter for lightweight client-side routing
- **State Management:** TanStack Query (React Query) for server state with optimistic updates
- **UI Components:** Radix UI primitives with shadcn/ui design system
- **Styling:** Tailwind CSS with custom design tokens
- **Typography:** Inter font family loaded from Google Fonts CDN
- **Real-time:** Custom useWebSocket hook for live updates

**Key Design Decisions:**
- Component-based architecture with reusable UI primitives
- Data fetching and caching centralized through React Query
- Custom theme system supporting light/dark modes with CSS variables
- Responsive design with mobile-first approach
- Real-time data synchronization via WebSocket

**Pages:**
- `/` - Public status page showing service health and incidents
- `/dashboard` - Internal dashboard for managing monitors and incidents
- `/not-found` - 404 error page

### Backend Architecture

**Runtime:** Node.js with Express server
- **Build Tool:** esbuild for production bundling
- **Development:** tsx for TypeScript execution
- **API Pattern:** RESTful endpoints under `/api` prefix

**Key Design Decisions:**
- Separation of concerns with dedicated routing, storage, and database layers
- Request logging middleware for all API calls
- Session-based authentication using connect-pg-simple
- Type-safe data validation with Zod schemas

**API Endpoints:**
- `GET/POST /api/monitors` - Manage service monitors
- `GET/PATCH/DELETE /api/monitors/:id` - Individual monitor operations
- `GET/POST /api/incidents` - Manage incidents
- `GET/POST /api/incidents/:id/updates` - Incident updates
- `GET /api/status` - Overall system status

### Data Storage

**Database:** PostgreSQL via Neon serverless
- **ORM:** Drizzle ORM for type-safe database access
- **Schema Location:** `shared/schema.ts` for isomorphic type sharing
- **Migrations:** Managed through drizzle-kit

**Data Models:**
1. **Users** - Authentication and authorization
2. **Monitors** - Service endpoints to monitor (name, url, type, interval, status, metrics)
3. **Incidents** - Service disruptions (title, status, severity, timestamps)
4. **Incident Updates** - Timeline of incident resolution
5. **Incident Monitors** - Many-to-many relationship for affected services
6. **Ping History** - Historical uptime data for metrics calculation

**Key Design Decisions:**
- UUID primary keys for all tables
- Denormalized uptime calculations stored on monitors for performance
- Timestamp tracking for incident lifecycle management
- Separate ping history table for granular metrics without bloating monitor table

### Authentication & Authorization

**Pattern:** Session-based authentication
- Sessions stored in PostgreSQL using connect-pg-simple
- User credentials hashed before storage
- Protected routes require valid session

**Key Design Decisions:**
- Stateful sessions preferred over JWT for simplicity
- Database-backed sessions for horizontal scalability
- User schema prepared but authentication flow not fully implemented

## External Dependencies

### Third-Party Services

**Database:** Neon Serverless PostgreSQL
- Accessed via `@neondatabase/serverless` with WebSocket support
- Connection string required in `DATABASE_URL` environment variable

### UI Libraries

**Component Primitives:** Radix UI
- Comprehensive set of accessible, unstyled components
- Includes: Dialog, Dropdown, Select, Toast, Tooltip, Accordion, etc.

**Charting:** Recharts
- Response time visualization
- Uptime trend charts

### Development Tools

**Replit Integration:**
- Runtime error overlay for development
- Cartographer plugin for code navigation
- Development banner for environment awareness

**Type Safety:**
- Drizzle-Zod for schema-to-Zod conversion
- Shared types between frontend and backend via `@shared` alias

### Styling & Design

**CSS Framework:** Tailwind CSS
- Custom configuration with design tokens
- PostCSS for processing
- Custom color system with HSL values
- Status-specific colors (operational, degraded, down)

**Design System:**
- shadcn/ui component library (New York style)
- Inter font family from Google Fonts
- Neutral color palette as base
- Consistent spacing scale (2, 4, 6, 8)