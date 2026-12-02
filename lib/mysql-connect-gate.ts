import { Socket } from "node:net"

/**
 * Abre las conexiones MySQL de una en una.
 *
 * La red del servidor descarta parte de las conexiones que llegan a la vez, y el sistema las reintenta tras
 * 1, 3 o 7 s. Un listado en frío abre hasta 10 pools (Color Center + comun por empresa): todas juntas tardaban
 * de 3 a 8 s; por turnos, unos 150 ms. Solo se espera turno para conectar, no para consultar.
 */
type GateState = { busy: boolean; queue: Array<(done: () => void) => void> }

const globalForGate = globalThis as typeof globalThis & { __mysqlConnectGate?: GateState }
const gate: GateState = (globalForGate.__mysqlConnectGate ??= { busy: false, queue: [] })

function next(): void {
  if (gate.busy) return
  const task = gate.queue.shift()
  if (!task) return
  gate.busy = true
  task(() => {
    gate.busy = false
    next()
  })
}

/** Socket para la opción `stream` de mysql2; se conecta cuando le toca su turno. */
export function createGatedSocket(host: string, port: number): Socket {
  const socket = new Socket()
  socket.setNoDelay(true)
  gate.queue.push((done) => {
    // connectTimeout de mysql2 pudo destruirlo mientras esperaba turno.
    if (socket.destroyed) {
      done()
      return
    }
    let released = false
    const release = () => {
      if (released) return
      released = true
      done()
    }
    socket.once("connect", () => {
      socket.setKeepAlive(true, 0)
      release()
    })
    socket.once("error", release)
    socket.once("close", release)
    socket.connect(port, host)
  })
  next()
  return socket
}
