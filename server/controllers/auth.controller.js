const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../db');

/**
 * User Signup
 */
const signup = async (req, res) => {
  try {
    const { name, email, password } = req.body ?? {};

    // Input validation
    if (typeof name !== 'string' || !name.trim() ||
        typeof email !== 'string' || !email || typeof password !== 'string' || !password) {
      return res.status(400).json({ 
        error: 'Bad Request', 
        message: 'Name, email, and password are required' 
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Valid email format is required'
      });
    }
    // bcrypt ignores bytes beyond 72; do not register an ambiguous password.
    if (password.length < 6 || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Password must be at least 6 characters and at most 72 UTF-8 bytes'
      });
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email }
    });

    if (existingUser) {
      return res.status(409).json({ 
        error: 'Conflict', 
        message: 'User with this email already exists' 
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create new user
    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        // role defaults to STUDENT based on schema
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true
      }
    });

    return res.status(201).json({
      message: 'User created successfully',
      user: newUser
    });
  } catch (error) {
    // The uniqueness constraint handles simultaneous signup requests.
    if (error.code === 'P2002') {
      return res.status(409).json({
        error: 'Conflict',
        message: 'User with this email already exists'
      });
    }
    console.error('Signup error:', error);
    return res.status(500).json({ 
      error: 'Internal Server Error', 
      message: 'An error occurred during signup' 
    });
  }
};

/**
 * User Login
 */
const login = async (req, res) => {
  try {
    const { email, password } = req.body ?? {};

    // Input validation
    if (typeof email !== 'string' || !email || typeof password !== 'string' || !password) {
      return res.status(400).json({ 
        error: 'Bad Request', 
        message: 'Email and password are required' 
      });
    }

    // Find user by email
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        password: true
      }
    });

    // User not found
    if (!user) {
      return res.status(401).json({ 
        error: 'Unauthorized', 
        message: 'Invalid email or password' 
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return res.status(401).json({ 
        error: 'Unauthorized', 
        message: 'Invalid email or password' 
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      { 
        userId: user.id, 
        role: user.role 
      },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    // Return token and user info (without password hash)
    return res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ 
      error: 'Internal Server Error', 
      message: 'An error occurred during login' 
    });
  }
};

/**
 * Return only the current authenticated user's public-to-self profile.
 * Preferences are read from the database, not from JWT claims or query parameters.
 */
const profile = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        whatsappNumber: true,
        whatsappOptIn: true
      }
    });
    if (!user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Account is no longer available'
      });
    }
    if (user.role !== req.user.role) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Account role changed; sign in again'
      });
    }
    const { whatsappNumber, ...identity } = user;
    return res.json({ user: { ...identity, phoneNumber: whatsappNumber } });
  } catch {
    // Do not return storage errors or account details.
    console.error('Unable to load authenticated profile');
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Unable to load profile'
    });
  }
};

module.exports = {
  signup,
  login,
  profile
};
