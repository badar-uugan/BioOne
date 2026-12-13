import * as B1Pay from '../features/b1pay/route'
import * as B1Attend from '../features/b1attend/route'
import { product as passProduct } from '../features/b1pass/product'
import { product as careProduct } from '../features/b1care/product'

const features = [B1Pay, B1Attend]

export const products = features.map(({ product }) => product)
export const productRoutes = features.map(({ route }) => route)

export const activeProducts = [B1Pay.product, B1Attend.product]
export const futureProducts: { name: string; category: string; summary: string; status: string; icon: never; tone: string }[] = []

/** B1Pass is live as a demo, but it is not a registration service yet (no backend membership), so it is listed apart from activeProducts. */
export const demoProducts = [passProduct, careProduct]
