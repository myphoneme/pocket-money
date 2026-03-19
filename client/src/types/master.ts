export interface MerchantMaster {
    id: string;
    merchant_name: string;
    category_id?: string;
    category_name?: string;
    category?: string; // backward-compat field
}

export interface CategoryMaster {
    id: string;
    name: string;
}
