-- ============================================================================
-- dbo.ImportForecastList — các ô nhu cầu (nhà máy × NL) của một version Forecast (TVP, F03b).
-- ============================================================================
IF TYPE_ID(N'dbo.ImportForecastList') IS NULL
    CREATE TYPE dbo.ImportForecastList AS TABLE (
        FactoryID      INT           NOT NULL,
        MaterialID     INT           NOT NULL,
        ForecastQtyKg  DECIMAL(18,0) NOT NULL,
        PRIMARY KEY (FactoryID, MaterialID)
    );
GO
