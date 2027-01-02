# 🔐 Authentication API Testing Guide

## Backend trust boundary

Protected backend endpoints require a real signed, expiring HS256 JWT carrying an
integer user ID and a supported role. Missing or malformed bearer headers return
401; invalid, expired or invalid-claim tokens return 403. The former demo behavior
that injected an admin identity is not supported. The static/demo frontend's
placeholder token is not a backend credential. Keep deployment disabled until
the frontend uses a genuine login and other authorization/provider boundaries
have been reviewed. This change does not provide token revocation or real-time
role refresh.

Use a disposable SQLite file with synthetic test credentials for regression tests,
never an existing user database or production signing secret:

```sh
cd server
export DATABASE_URL="file:/tmp/preppioneer-auth-test-$(date +%s).db"
export JWT_SECRET="synthetic-local-test-only"
export NODE_ENV=test
npm ci
npx prisma generate
npx prisma migrate deploy
npx jest --runInBand --coverage=false __tests__/auth.test.js
```

The protected and admin endpoints in the Jest harness are synthetic routes; no
WhatsApp, AI provider or production data are contacted.

## 📍 Base URL
```
http://localhost:5000/api
```

## 🛣️ Available Endpoints

### 1. **User Signup** (Create New Account)
**Endpoint:** `POST /api/auth/signup`

**Request Body:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "securePassword123"
}
```

**Success Response (201):**
```json
{
  "message": "User created successfully",
  "user": {
    "id": 1,
    "email": "john@example.com",
    "name": "John Doe",
    "role": "STUDENT",
    "createdAt": "2025-11-17T..."
  }
}
```

**Error Responses:**
- `400` - Missing or invalid fields, including email format and signup password length (at least six characters, at most 72 UTF-8 bytes)
- `409` - User already exists

---

### 2. **User Login** (Get JWT Token)
**Endpoint:** `POST /api/auth/login`

**Request Body:**
```json
{
  "email": "john@example.com",
  "password": "securePassword123"
}
```

**Success Response (200):**
```json
{
  "message": "Login successful",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "email": "john@example.com",
    "name": "John Doe",
    "role": "STUDENT"
  }
}
```

**Error Responses:**
- `400` - Missing email or password
- `401` - Invalid credentials

---

### 3. **Protected Route Test** (Token Verification)
**Endpoint:** `GET /api/test/protected` (Jest harness only, not a live server route)

**Headers:**
```
Authorization: Bearer YOUR_JWT_TOKEN_HERE
```

**Success Response (200):**
```json
{
  "message": "Access Granted",
  "user": {
    "userId": 1,
    "role": "STUDENT"
  }
}
```

**Error Responses:**
- `401` - No token provided
- `403` - Invalid or expired token

---

## 🧪 Testing with cURL

### Signup
```bash
curl -X POST http://localhost:5000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"John Doe\",\"email\":\"john@example.com\",\"password\":\"securePassword123\"}"
```

### Login
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"john@example.com\",\"password\":\"securePassword123\"}"
```

### Protected Route
```bash
curl -X GET http://localhost:5000/api/test/history \
  -H "Authorization: Bearer YOUR_JWT_TOKEN_HERE"
```

---

## 🧪 Testing with PowerShell

### Signup
```powershell
$body = @{
    name = "John Doe"
    email = "john@example.com"
    password = "securePassword123"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:5000/api/auth/signup" -Method Post -Body $body -ContentType "application/json"
```

### Login
```powershell
$body = @{
    email = "john@example.com"
    password = "securePassword123"
} | ConvertTo-Json

$response = Invoke-RestMethod -Uri "http://localhost:5000/api/auth/login" -Method Post -Body $body -ContentType "application/json"
$token = $response.token
```

### Protected Route
```powershell
$headers = @{
    Authorization = "Bearer $token"
}

Invoke-RestMethod -Uri "http://localhost:5000/api/test/history" -Method Get -Headers $headers
```

---

## 🔑 User Roles
Based on the Prisma schema, the following roles are available:
- `STUDENT` (default)
- `INSTRUCTOR`
- `ADMIN`

---

## 🔒 Security Features
- ✅ Password hashing with bcryptjs (salt rounds: 10)
- ✅ JWT tokens with 24-hour expiration
- ✅ Token verification middleware
- ✅ Protected routes with role extraction
- ✅ Secure error messages (no sensitive data leakage)

---

## 📝 Environment Variables
Ensure these are set in `server/.env`:
```env
JWT_SECRET=your_super_secret_jwt_key_change_this_in_production_2024
PORT=5000
CLIENT_URL=http://localhost:5173
DATABASE_URL="file:./dev.db"
```

**⚠️ IMPORTANT:** Change `JWT_SECRET` in production!
