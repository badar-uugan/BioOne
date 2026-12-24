import * as B1Pay from '../features/b1pay/route'
import * as B1Attend from '../features/b1attend/route'
import { product as passProduct } from '../features/b1pass/product'
import { product as careProduct } from '../features/b1care/product'

const features = [B1Pay, B1Attend]

export const products = features.map(({ product }) => product)
export const productRoutes = features.map(({ route }) => route)

/** The four live solutions, in the order they are shown everywhere. */
export const solutions = [B1Pay.product, passProduct, B1Attend.product, careProduct]
export const futureProducts: { name: string; category: string; summary: string; status: string; icon: never; tone: string }[] = []
