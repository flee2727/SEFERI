export type VehicleTypeOption = 'Çekici' | 'Kamyon' | 'Kamyonet' | 'Panelvan';

export type VehicleModelOption = {
  name: string;
  defaultFuelConsumption: number;
};

export type VehicleBrandOption = {
  name: string;
  models: VehicleModelOption[];
};

export type VehicleTypeCatalog = {
  type: VehicleTypeOption;
  brands: VehicleBrandOption[];
};

export const VEHICLE_CATALOG: VehicleTypeCatalog[] = [
  {
    type: 'Çekici',
    brands: [
      {
        name: 'Ford Trucks',
        models: [
          { name: 'F-MAX 500', defaultFuelConsumption: 31.5 },
          { name: '1848T', defaultFuelConsumption: 32.0 },
          { name: '1842T', defaultFuelConsumption: 31.0 },
        ],
      },
      {
        name: 'Mercedes-Benz',
        models: [
          { name: 'Actros 1848 LS', defaultFuelConsumption: 31.2 },
          { name: 'Actros 1851 LS', defaultFuelConsumption: 32.4 },
          { name: 'Actros 1845 LS', defaultFuelConsumption: 30.5 },
          { name: 'Axor 1840 LS', defaultFuelConsumption: 33.0 },
        ],
      },
      {
        name: 'Scania',
        models: [
          { name: 'R 450', defaultFuelConsumption: 30.8 },
          { name: 'R 500', defaultFuelConsumption: 32.2 },
          { name: 'S 500', defaultFuelConsumption: 32.5 },
          { name: 'G 410', defaultFuelConsumption: 29.8 },
        ],
      },
      {
        name: 'Volvo',
        models: [
          { name: 'FH 460', defaultFuelConsumption: 30.9 },
          { name: 'FH 500', defaultFuelConsumption: 31.8 },
          { name: 'FH 540', defaultFuelConsumption: 33.2 },
          { name: 'FM 420', defaultFuelConsumption: 29.5 },
        ],
      },
      {
        name: 'MAN',
        models: [
          { name: 'TGX 18.470', defaultFuelConsumption: 31.0 },
          { name: 'TGX 18.510', defaultFuelConsumption: 32.2 },
          { name: 'TGS 18.420', defaultFuelConsumption: 30.2 },
        ],
      },
      {
        name: 'Renault Trucks',
        models: [
          { name: 'T 460', defaultFuelConsumption: 31.4 },
          { name: 'T 480', defaultFuelConsumption: 32.0 },
          { name: 'T 520', defaultFuelConsumption: 33.1 },
        ],
      },
      {
        name: 'DAF',
        models: [
          { name: 'XF 480', defaultFuelConsumption: 31.1 },
          { name: 'XF 530', defaultFuelConsumption: 32.8 },
          { name: 'XG+ 480', defaultFuelConsumption: 30.5 },
        ],
      },
      {
        name: 'Iveco',
        models: [
          { name: 'S-Way 460', defaultFuelConsumption: 31.3 },
          { name: 'S-Way 510', defaultFuelConsumption: 32.5 },
          { name: 'Stralis 460', defaultFuelConsumption: 32.0 },
        ],
      },
    ],
  },
  {
    type: 'Kamyon',
    brands: [
      {
        name: 'Ford Trucks',
        models: [
          { name: 'Cargo 2533', defaultFuelConsumption: 27.5 },
          { name: 'Cargo 3233SD', defaultFuelConsumption: 29.0 },
          { name: 'Cargo 4142D', defaultFuelConsumption: 34.0 },
        ],
      },
      {
        name: 'Mercedes-Benz',
        models: [
          { name: 'Arocs 3342', defaultFuelConsumption: 33.5 },
          { name: 'Atego 1518', defaultFuelConsumption: 21.0 },
          { name: 'Atego 2124', defaultFuelConsumption: 24.5 },
        ],
      },
      {
        name: 'MAN',
        models: [
          { name: 'TGM 18.290', defaultFuelConsumption: 25.0 },
          { name: 'TGS 33.400', defaultFuelConsumption: 32.0 },
          { name: 'TGL 12.220', defaultFuelConsumption: 19.5 },
        ],
      },
      {
        name: 'Iveco',
        models: [
          { name: 'Eurocargo 160E25', defaultFuelConsumption: 22.0 },
          { name: 'T-Way 410', defaultFuelConsumption: 33.5 },
        ],
      },
      {
        name: 'Isuzu',
        models: [
          { name: 'NPR 10 Long', defaultFuelConsumption: 17.5 },
          { name: 'NQR 3D', defaultFuelConsumption: 19.0 },
        ],
      },
    ],
  },
  {
    type: 'Kamyonet',
    brands: [
      {
        name: 'Ford',
        models: [
          { name: 'Transit Kamyonet 350M', defaultFuelConsumption: 10.5 },
          { name: 'Transit Kamyonet 350L', defaultFuelConsumption: 11.2 },
          { name: 'Transit Kamyonet 470E', defaultFuelConsumption: 12.0 },
        ],
      },
      {
        name: 'Mercedes-Benz',
        models: [
          { name: 'Sprinter 315 CDI Kamyonet', defaultFuelConsumption: 10.8 },
          { name: 'Sprinter 516 CDI Kamyonet', defaultFuelConsumption: 12.4 },
        ],
      },
      {
        name: 'Iveco',
        models: [
          { name: 'Daily 35S15', defaultFuelConsumption: 11.0 },
          { name: 'Daily 70C18', defaultFuelConsumption: 14.5 },
        ],
      },
      {
        name: 'Isuzu',
        models: [
          { name: 'NLR 3.0', defaultFuelConsumption: 13.5 },
          { name: 'D-Max 1.9 Tek Kabin', defaultFuelConsumption: 8.5 },
        ],
      },
      {
        name: 'Mitsubishi Fuso',
        models: [
          { name: 'Canter 3B13', defaultFuelConsumption: 13.0 },
          { name: 'Canter 8B15', defaultFuelConsumption: 15.5 },
        ],
      },
    ],
  },
  {
    type: 'Panelvan',
    brands: [
      {
        name: 'Ford',
        models: [
          { name: 'Transit Van 350L', defaultFuelConsumption: 9.8 },
          { name: 'Transit Van 350E Jumbo', defaultFuelConsumption: 10.6 },
          { name: 'Transit Custom 320L', defaultFuelConsumption: 8.2 },
        ],
      },
      {
        name: 'Mercedes-Benz',
        models: [
          { name: 'Sprinter Panelvan 317 CDI', defaultFuelConsumption: 10.2 },
          { name: 'Sprinter Panelvan 417 CDI', defaultFuelConsumption: 11.4 },
          { name: 'Vito 114 CDI', defaultFuelConsumption: 7.8 },
        ],
      },
      {
        name: 'Volkswagen',
        models: [
          { name: 'Crafter Panelvan 2.0 TDI', defaultFuelConsumption: 10.0 },
          { name: 'Transporter Panelvan 2.0 TDI', defaultFuelConsumption: 8.0 },
        ],
      },
      {
        name: 'Peugeot',
        models: [
          { name: 'Boxer Van 2.2 BlueHDi', defaultFuelConsumption: 9.6 },
          { name: 'Expert Van 2.0 BlueHDi', defaultFuelConsumption: 7.4 },
        ],
      },
      {
        name: 'Fiat Professional',
        models: [
          { name: 'Ducato Maxi Van 2.2 Multijet', defaultFuelConsumption: 9.8 },
          { name: 'Scudo Van 2.0 BlueHDi', defaultFuelConsumption: 7.5 },
        ],
      },
      {
        name: 'Renault',
        models: [
          { name: 'Master Panelvan 2.3 dCi', defaultFuelConsumption: 9.7 },
          { name: 'Trafic Panelvan 2.0 dCi', defaultFuelConsumption: 7.6 },
        ],
      },
      {
        name: 'Iveco',
        models: [
          { name: 'Daily Panelvan 35S16', defaultFuelConsumption: 10.5 },
          { name: 'Daily Panelvan 50C18', defaultFuelConsumption: 12.0 },
        ],
      },
    ],
  },
];