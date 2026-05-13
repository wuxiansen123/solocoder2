const authService = require('../services/authService');
const { successResponse, errorResponse, AppError } = require('../middleware');

const register = async (req, res, next) => {
  try {
    const { email, password, name } = req.body;

    if (!email || !password || !name) {
      return errorResponse(res, 'Email, password, and name are required', 400);
    }

    const user = await authService.register({ email, password, name });

    return successResponse(res, {
      user: user.toJSON(),
    });
  } catch (err) {
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password, rememberMe } = req.body;

    if (!email || !password) {
      return errorResponse(res, 'Email and password are required', 400);
    }

    const result = await authService.login({
      email,
      password,
      rememberMe,
    });

    return successResponse(res, {
      user: result.user.toJSON(),
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });
  } catch (err) {
    next(err);
  }
};

const refreshToken = async (req, res, next) => {
  try {
    const { refreshToken: token } = req.body;

    if (!token) {
      return errorResponse(res, 'Refresh token is required', 400);
    }

    const result = await authService.refreshToken(token);

    return successResponse(res, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });
  } catch (err) {
    next(err);
  }
};

const logout = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    await authService.logout(refreshToken);

    return successResponse(res, { message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
};

const logoutAll = async (req, res, next) => {
  try {
    await authService.logoutAll(req.user.id);

    return successResponse(res, { message: 'All sessions logged out successfully' });
  } catch (err) {
    next(err);
  }
};

const getCurrentUser = async (req, res, next) => {
  try {
    return successResponse(res, {
      user: req.user.toJSON(),
    });
  } catch (err) {
    next(err);
  }
};

const googleAuth = async (req, res, next) => {
  try {
    const { googleId, email, name, avatarUrl } = req.body;

    if (!googleId || !email) {
      return errorResponse(res, 'Google ID and email are required', 400);
    }

    const result = await authService.googleOAuthLogin({
      googleId,
      email,
      name,
      avatarUrl,
    });

    return successResponse(res, {
      user: result.user.toJSON(),
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  register,
  login,
  refreshToken,
  logout,
  logoutAll,
  getCurrentUser,
  googleAuth,
};
