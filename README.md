# Digital Loyalty Card Platform (LaaS)

A comprehensive full-stack digital loyalty card platform that enables merchants to create and manage loyalty programs while allowing customers to join programs, collect rewards, and redeem benefits.

## Features

### User Roles
- **Merchant**: Create and manage digital loyalty cards with customizable rewards, stamps, cashback, etc.
- **Customer**: Join loyalty programs by scanning QR codes, track points/stamps, and redeem rewards

### Loyalty Card Types
- Stamps (1 to 30 stamps)
- Cashback points
- Discounts and coupons
- Membership tiers with payment integration
- Gift cards and multipass/frequency cards

### Platform Features
- QR Code generation and scanning
- Apple Wallet (pkpass) and Google Wallet integration
- Push notifications for engagement
- Referral system with automatic bonus credits
- Admin dashboard with analytics
- Internationalization support
- Mobile-first responsive design

## Tech Stack

### Backend
- Node.js with Express
- PostgreSQL database
- JWT authentication
- Prisma ORM
- QR code generation
- Apple/Google Wallet integration

### Frontend
- React (Web)
- React Native (Mobile)
- TypeScript
- Tailwind CSS
- React Query for state management

## Project Structure

```
laas/
├── backend/          # Node.js Express API
├── frontend/         # React web application
├── mobile/           # React Native mobile app
├── shared/           # Shared types and utilities
└── docs/             # Documentation
```

## Getting Started

1. Clone the repository
2. Install dependencies for each module
3. Set up environment variables
4. Run database migrations
5. Start development servers

Detailed setup instructions are available in each module's README.

## Development Workflow

1. Merchant logs in → creates loyalty card → shares QR code
2. Customer scans QR code → signs up → collects stamps/cashback → redeems rewards
3. Staff uses scanner app for adding points or redeeming rewards

## License

MIT License