function publicUser({ googleSub, ...safe }) {
  return safe;
}

function createUserController(service) {
  async function getAllUsers(req, res) {
    const data = await service.getAllUsers(res.locals.validated.query);
    data.items = data.items.map(publicUser);
    res.json({ success: true, message: 'Users retrieved successfully', data });
  }

  async function getUserById(req, res) {
    const data = await service.getUserById(res.locals.validated.params.id);
    res.json({ success: true, message: 'User retrieved successfully', data: publicUser(data) });
  }

  async function createUser(req, res) {
    const data = await service.createUser(res.locals.validated.body);
    res.status(201).json({ success: true, message: 'User created successfully', data: publicUser(data) });
  }

  async function updateUser(req, res) {
    const { params, body } = res.locals.validated;
    const data = await service.updateUser(params.id, body);
    res.json({ success: true, message: 'User updated successfully', data: publicUser(data) });
  }

  async function deleteUser(req, res) {
    const data = await service.deleteUser(res.locals.validated.params.id);
    res.json({ success: true, message: 'User deleted successfully', data });
  }

  return { getAllUsers, getUserById, createUser, updateUser, deleteUser };
}

module.exports = { createUserController };
