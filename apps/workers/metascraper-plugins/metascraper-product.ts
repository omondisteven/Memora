// apps/workers/metascraper-plugins/metascraper-product.ts
import type { Rules } from 'metascraper';

const metascraperProduct = (): Rules => {
  return {
    price: [
      // Schema.org
      ({ htmlDom: $ }) => $('meta[property="product:price:amount"]').attr('content'),
      ({ htmlDom: $ }) => $('meta[itemprop="price"]').attr('content'),
      ({ htmlDom: $ }) => {
        const schemaScript = $('script[type="application/ld+json"]').text();
        try {
          const data = JSON.parse(schemaScript);
          const findPrice = (obj: any) => {
            if (obj.price) return obj.price;
            if (obj.offers && obj.offers.price) return obj.offers.price;
            return null;
          };
          
          if (Array.isArray(data)) {
            for (const item of data) {
              const price = findPrice(item);
              if (price) return price;
            }
          } else {
            return findPrice(data);
          }
        } catch (e) {
          return null;
        }
      },
      
      // Open Graph
      ({ htmlDom: $ }) => $('meta[property="og:price:amount"]').attr('content'),
      
      // Common CSS classes
      ({ htmlDom: $ }) => $('.price, .product-price, .current-price').first().text(),
      
      // Pattern matching
      ({ htmlDom: $, url }) => {
        const text = $('body').text();
        const priceRegex = /(?:\$|€|£|¥|₹|R\$|KSh)\s*(\d+(?:[.,]\d+)?)/;
        const match = text.match(priceRegex);
        return match ? match[1] : null;
      }
    ],
    
    currency: [
      ({ htmlDom: $ }) => $('meta[property="product:price:currency"]').attr('content'),
      ({ htmlDom: $ }) => $('meta[itemprop="priceCurrency"]').attr('content'),
      ({ htmlDom: $ }) => {
        const schemaScript = $('script[type="application/ld+json"]').text();
        try {
          const data = JSON.parse(schemaScript);
          const findCurrency = (obj: any) => {
            if (obj.priceCurrency) return obj.priceCurrency;
            if (obj.offers && obj.offers.priceCurrency) return obj.offers.priceCurrency;
            return null;
          };
          
          if (Array.isArray(data)) {
            for (const item of data) {
              const currency = findCurrency(item);
              if (currency) return currency;
            }
          } else {
            return findCurrency(data);
          }
        } catch (e) {
          return null;
        }
      },
      
      // Infer from symbol
      ({ htmlDom: $ }) => {
        const priceText = $('.price, .product-price').first().text();
        if (priceText.includes('$')) return 'USD';
        if (priceText.includes('€')) return 'EUR';
        if (priceText.includes('£')) return 'GBP';
        if (priceText.includes('KSh')) return 'KES';
        return null;
      }
    ],
    
    availability: [
      ({ htmlDom: $ }) => $('meta[itemprop="availability"]').attr('content'),
      ({ htmlDom: $ }) => $('link[itemprop="availability"]').attr('href'),
      ({ htmlDom: $ }) => {
        const schemaScript = $('script[type="application/ld+json"]').text();
        try {
          const data = JSON.parse(schemaScript);
          const findAvailability = (obj: any) => {
            if (obj.availability) return obj.availability;
            if (obj.offers && obj.offers.availability) return obj.offers.availability;
            return null;
          };
          
          if (Array.isArray(data)) {
            for (const item of data) {
              const availability = findAvailability(item);
              if (availability) return availability;
            }
          } else {
            return findAvailability(data);
          }
        } catch (e) {
          return null;
        }
      }
    ],
    
    brand: [
      ({ htmlDom: $ }) => $('meta[itemprop="brand"]').attr('content'),
      ({ htmlDom: $ }) => $('meta[property="product:brand"]').attr('content'),
      ({ htmlDom: $ }) => {
        const schemaScript = $('script[type="application/ld+json"]').text();
        try {
          const data = JSON.parse(schemaScript);
          const findBrand = (obj: any) => {
            if (obj.brand) {
              if (typeof obj.brand === 'string') return obj.brand;
              if (obj.brand.name) return obj.brand.name;
            }
            return null;
          };
          
          if (Array.isArray(data)) {
            for (const item of data) {
              const brand = findBrand(item);
              if (brand) return brand;
            }
          } else {
            return findBrand(data);
          }
        } catch (e) {
          return null;
        }
      }
    ],
    
    sku: [
      ({ htmlDom: $ }) => $('meta[itemprop="sku"]').attr('content'),
      ({ htmlDom: $ }) => {
        const schemaScript = $('script[type="application/ld+json"]').text();
        try {
          const data = JSON.parse(schemaScript);
          const findSku = (obj: any) => obj.sku || null;
          
          if (Array.isArray(data)) {
            for (const item of data) {
              const sku = findSku(item);
              if (sku) return sku;
            }
          } else {
            return findSku(data);
          }
        }catch (e) {
          return null;
        }
      }
    ]
  };
};

export default metascraperProduct;