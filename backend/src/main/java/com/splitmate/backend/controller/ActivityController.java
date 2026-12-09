package com.splitmate.backend.controller;

import com.splitmate.backend.entity.ActivityLog;
import com.splitmate.backend.repository.ActivityLogRepository;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/groups/{groupId}/activities")
public class ActivityController {

    private final ActivityLogRepository activityRepo;

    public ActivityController(ActivityLogRepository activityRepo) {
        this.activityRepo = activityRepo;
    }

    @GetMapping
    public List<ActivityLog> listActivities(@PathVariable UUID groupId) {
        return activityRepo.findByGroupIdOrderByCreatedAtDesc(groupId);
    }
}
