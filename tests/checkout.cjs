// The two attempts in the README demo. No network or payment provider.
const assert = require('node:assert/strict')

async function checkout(useKey) {
  const cart = { sku: 'tea' }
  const orders = []
  const saved = new Map()
  let attempts = 0

  async function postOrder(cart, key) {
    attempts++
    if (key && saved.has(key)) return saved.get(key)
    const order = { id: orders.length + 1, cart }
    orders.push(order)
    if (key) saved.set(key, order)
    // Simulate a successful commit followed by a gateway timeout.
    if (attempts === 1) throw Object.assign(Error('Timeout'), { status: 504 })
    return order
  }

  async function retry(submit) {
    try {
      return await submit()
    } catch (error) {
      if (error.status !== 504) throw error
      return submit()
    }
  }

  const key = 'checkout-1'
  if (useKey) await retry(() => postOrder(cart, key))
  else await retry(() => postOrder(cart))
  return { attempts, orders: orders.length }
}

async function verify() {
  const before = await checkout(false)
  const after = await checkout(true)
  assert.deepEqual(before, { attempts: 2, orders: 2 })
  assert.deepEqual(after, { attempts: 2, orders: 1 })
  return { before, after }
}

if (require.main === module) verify().then(console.log)
module.exports = verify
