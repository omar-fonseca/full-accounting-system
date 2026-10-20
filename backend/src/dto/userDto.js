function userDto(user) {
  return { id: String(user._id), nombre: user.nombre, email: user.email, role: user.role, station_id: user.station_id };
}
module.exports = { userDto };
