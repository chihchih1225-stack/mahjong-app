// Read-only projection for existing room members. The users API rules stay unchanged.
routerAdd("GET", "/api/mahjong/rooms/{roomId}/avatars", (e) => {
  e.response.header().set("Cache-Control", "private, no-store")
  const roomId = e.request.pathValue("roomId")
  const viewerId = e.auth.id
  const allowed = arrayOf(new DynamicModel({ id: "" }))
  e.app.db().newQuery(
    "SELECT rooms.id FROM rooms WHERE rooms.id = {:room} AND EXISTS (" +
    "SELECT 1 FROM room_members WHERE room = rooms.id AND user = {:viewer})"
  ).bind({ room: roomId, viewer: viewerId }).all(allowed)
  if (!allowed.length) throw new NotFoundError("Room not found")

  const rows = arrayOf(new DynamicModel({ id: "", avatar: "" }))
  e.app.db().newQuery(
    "SELECT u.id, u.avatar FROM users AS u JOIN rooms AS r ON r.id = {:room} " +
    "WHERE u.avatar <> '' AND EXISTS (SELECT 1 FROM room_members AS m WHERE m.room = r.id AND m.user = u.id) " +
    "AND EXISTS (SELECT 1 FROM room_members AS v WHERE v.room = r.id AND v.user = {:viewer})"
  ).bind({ room: roomId, viewer: viewerId }).all(rows)

  // Explicitly serialize the only two public-to-room fields, not the auth record.
  const items = []
  for (const row of rows) items.push({ id: row.id, avatar: row.avatar })
  return e.json(200, { items })
}, $apis.requireAuth("users"))
