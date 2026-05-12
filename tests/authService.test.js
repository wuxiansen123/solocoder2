const { expect } = require('chai');
const sinon = require('sinon');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { User } = require('../src/models');
const authService = require('../src/services/authService');

describe('AuthService', () => {
  let sandbox;
  const mockUserId = '11111111-1111-1111-1111-111111111111';

  beforeEach(() => {
    sandbox = sinon.createSandbox();
  });

  afterEach(() => {
    sandbox.restore();
  });

  describe('register', () => {
    it('应该创建新用户并返回用户数据', async () => {
      const mockUserData = {
        username: 'testuser',
        email: 'test@example.com',
        password: 'Test123456',
        name: 'Test User'
      };

      sandbox.stub(User, 'findOne').resolves(null);
      sandbox.stub(bcrypt, 'hash').resolves('hashed_password');
      sandbox.stub(User, 'create').resolves({
        id: mockUserId,
        username: 'testuser',
        email: 'test@example.com',
        name: 'Test User',
        toJSON: () => ({ id: mockUserId, username: 'testuser', email: 'test@example.com', name: 'Test User' })
      });

      const result = await authService.register(mockUserData);

      expect(result).to.exist;
      expect(result.user.username).to.equal('testuser');
      expect(result.user.email).to.equal('test@example.com');
      sinon.assert.calledOnce(User.create);
    });

    it('用户名已存在时应该抛出错误', async () => {
      sandbox.stub(User, 'findOne').onFirstCall().resolves({ id: 'existing-id' });

      try {
        await authService.register({
          username: 'existing',
          email: 'test@example.com',
          password: 'Test123456'
        });
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.statusCode).to.equal(409);
        expect(error.code).to.equal('USERNAME_EXISTS');
      }
    });

    it('邮箱已存在时应该抛出错误', async () => {
      sandbox.stub(User, 'findOne').onFirstCall().resolves(null);
      sandbox.stub(User, 'findOne').onSecondCall().resolves({ id: 'existing-id' });

      try {
        await authService.register({
          username: 'newuser',
          email: 'existing@example.com',
          password: 'Test123456'
        });
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.statusCode).to.equal(409);
        expect(error.code).to.equal('EMAIL_EXISTS');
      }
    });
  });

  describe('login', () => {
    it('应该验证用户并返回令牌', async () => {
      const mockUser = {
        id: mockUserId,
        username: 'testuser',
        email: 'test@example.com',
        password: 'hashed_password',
        is_active: true,
        organization_id: 'org-1',
        role: 'member',
        toJSON: () => ({ id: mockUserId, username: 'testuser', email: 'test@example.com', role: 'member' })
      };

      sandbox.stub(User, 'findOne').resolves(mockUser);
      sandbox.stub(bcrypt, 'compare').resolves(true);
      sandbox.stub(jwt, 'sign').returns('mock_token');

      const result = await authService.login('testuser', 'Test123456');

      expect(result).to.exist;
      expect(result.token).to.equal('mock_token');
      expect(result.user.username).to.equal('testuser');
    });

    it('用户名不存在时应该抛出错误', async () => {
      sandbox.stub(User, 'findOne').resolves(null);

      try {
        await authService.login('nonexistent', 'Test123456');
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.statusCode).to.equal(401);
        expect(error.code).to.equal('INVALID_CREDENTIALS');
      }
    });

    it('密码错误时应该抛出错误', async () => {
      const mockUser = {
        id: mockUserId,
        username: 'testuser',
        password: 'hashed_password',
        is_active: true
      };

      sandbox.stub(User, 'findOne').resolves(mockUser);
      sandbox.stub(bcrypt, 'compare').resolves(false);

      try {
        await authService.login('testuser', 'wrongpassword');
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.statusCode).to.equal(401);
        expect(error.code).to.equal('INVALID_CREDENTIALS');
      }
    });

    it('用户被禁用时应该抛出错误', async () => {
      const mockUser = {
        id: mockUserId,
        username: 'testuser',
        password: 'hashed_password',
        is_active: false
      };

      sandbox.stub(User, 'findOne').resolves(mockUser);
      sandbox.stub(bcrypt, 'compare').resolves(true);

      try {
        await authService.login('testuser', 'Test123456');
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.statusCode).to.equal(403);
        expect(error.code).to.equal('ACCOUNT_DISABLED');
      }
    });
  });

  describe('getUserById', () => {
    it('应该返回用户数据（不含密码）', async () => {
      const mockUser = {
        id: mockUserId,
        username: 'testuser',
        email: 'test@example.com',
        password: 'hashed_password',
        toJSON: () => ({ id: mockUserId, username: 'testuser', email: 'test@example.com' })
      };

      sandbox.stub(User, 'findByPk').resolves(mockUser);

      const result = await authService.getUserById(mockUserId);

      expect(result).to.exist;
      expect(result.username).to.equal('testuser');
      expect(result.password).to.be.undefined;
    });
  });

  describe('updateProfile', () => {
    it('应该更新用户资料', async () => {
      const mockUser = {
        id: mockUserId,
        name: 'Old Name',
        phone: null,
        avatar: null,
        save: sinon.stub(),
        toJSON: () => ({ id: mockUserId, name: 'New Name', phone: '1234567890' })
      };

      sandbox.stub(User, 'findByPk').resolves(mockUser);

      const result = await authService.updateProfile(mockUserId, {
        name: 'New Name',
        phone: '1234567890'
      });

      expect(result).to.exist;
      expect(result.name).to.equal('New Name');
      sinon.assert.calledOnce(mockUser.save);
    });
  });

  describe('changePassword', () => {
    it('应该验证旧密码并更新密码', async () => {
      const mockUser = {
        id: mockUserId,
        password: 'hashed_password',
        save: sinon.stub()
      };

      sandbox.stub(User, 'findByPk').resolves(mockUser);
      sandbox.stub(bcrypt, 'compare').resolves(true);
      sandbox.stub(bcrypt, 'hash').resolves('new_hashed_password');

      await authService.changePassword(mockUserId, 'old_password', 'new_password');

      sinon.assert.calledOnce(bcrypt.compare);
      sinon.assert.calledOnce(bcrypt.hash);
      sinon.assert.calledOnce(mockUser.save);
    });

    it('旧密码错误时应该抛出错误', async () => {
      const mockUser = {
        id: mockUserId,
        password: 'hashed_password'
      };

      sandbox.stub(User, 'findByPk').resolves(mockUser);
      sandbox.stub(bcrypt, 'compare').resolves(false);

      try {
        await authService.changePassword(mockUserId, 'wrong_password', 'new_password');
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.statusCode).to.equal(400);
        expect(error.code).to.equal('INVALID_OLD_PASSWORD');
      }
    });
  });
});
