package com.aianalyzer;

import com.aianalyzer.config.AppProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@EnableConfigurationProperties(AppProperties.class)
public class AiAppAnalyzerApplication {

    public static void main(String[] args) {
        SpringApplication.run(AiAppAnalyzerApplication.class, args);
    }
}
